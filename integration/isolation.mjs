import assert from 'node:assert/strict';
import { connect } from './cluster.mjs';
import { request, signIn, password } from '../tests/fixture.mjs';
import { handleDatabase, plannerSnapshot, reorderSubjects } from '../src/lib/database.mjs';
import { register, verifyCode } from '../src/lib/recovery.mjs';
import { cookieHash, randomToken } from '../src/lib/auth-support.mjs';
import { listSessions, manageAccount } from '../src/lib/account.mjs';
import { login, sessionStatus } from '../src/lib/api-auth.js';

const uuid = () => crypto.randomUUID();
const position = ({ id, updated_at }) => ({ id, updated_at });
const subject = { id:uuid(), name:'Test subject', color:'#af9fff', icon:'brain', sort_order:0, archived_at:null };
const book = { id:uuid(), subject_id:subject.id,title:'Text' };
const chapter = { id:uuid(),subject_id:subject.id,name:'First',status:'in_progress' };
const task = { id:uuid(), subject_id:subject.id,book_id:book.id,chapter_id:chapter.id,title:'Review',
    date:'2030-01-02',start_time:'23:30',end_time:'00:30',status:'pending',category:'lecture',priority:'high' };
const records = { subjects:subject,books:book,chapters:chapter,tasks:task,notes:{id:uuid(),text:'Personal',done:false} };
const version = async headers => (await (await sessionStatus(request('GET',undefined,headers))).json()).version;

async function crud(headers, table, method='GET', body, status=200) {
    const response = await handleDatabase(request(method,body,headers),table);
    assert.equal(response.status,status,table+' '+method+' returned '+response.status+' expected '+status);
    const result = await response.json();
    assert.ok(!JSON.stringify(result).includes('user_id'));
    return result.data;
}

async function reuse(db, runtime, clients, owners, direct) {
    const first = await connect(runtime);
    const second = await connect(runtime);
    try {
        const pid = async c => (await c.query('select pg_backend_pid() as id')).rows[0].id;
        if (!direct) assert.equal(await pid(first),await pid(second));
        // A maintenance switch or revocation must serialize behind admitted planner work.
        const token = cookieHash(request('GET',undefined,clients[0]));
        await first.query('begin');
        await first.query('select day_planner.require_open(false)');
        await first.query('select day_planner.bind_session($1)',[token]);
        assert.ok((await first.query('select day_planner.lock_planner_session() as live')).rows[0].live);
        await assert.rejects(db.query('select from day_planner.deployment for update nowait'),{code:'55P03'});
        const sessionLock = 'select from day_planner.sessions where token_hash=$1 for update nowait';
        await assert.rejects(db.query(sessionLock,[token]),{code:'55P03'});
        await first.query('commit');
        assert.equal((await db.query(sessionLock,[token])).rowCount,1);
        assert.equal((await db.query('select from day_planner.deployment for update nowait')).rowCount,1);
        for (let i=0;i<12;i++) {
            const client = i%2 ? first : second;
            const user = i%3;
            await client.query('begin');
            const hash = cookieHash(request('GET',undefined,clients[user]));
            const id = (await client.query('select day_planner.bind_session($1) as id',[hash])).rows[0].id;
            assert.equal(id,owners[user]);
            const rows = await client.query('select distinct user_id from day_planner.notes');
            assert.deepEqual(rows.rows,[{user_id:id}]);
            if (i%4 === 0) {
                await assert.rejects(client.query('update day_planner.notes set user_id=$1',[owners[(user+1)%3]]),
                    e => ['23514','42501'].includes(e.code));
            } else if (i%4 === 1) {
                await client.query("set local statement_timeout='15ms'");
                await assert.rejects(client.query('select pg_sleep(0.1)'),{code:'57014'});
            }
            await client.query(i%4===3 ? 'commit':'rollback');
            assert.equal((await second.query('select * from day_planner.notes')).rowCount,0);
        }
        for (const target of ['users','sessions','recovery_codes','reset_grants','login_limits','deployment']) {
            await assert.rejects(first.query('select * from day_planner.'+target),{code:'42501'});
        }
        await assert.rejects(first.query('select day_planner.replace_codes($1,$2)',[owners[0],[]]),{code:'42501'});
        const buckets = [randomToken(),randomToken(),randomToken()];
        const attempts = await Promise.all([first,second].map(async client=>{
            let allowed = 0;
            for (let i=0;i<6;i++) {
                const result = await client.query("select day_planner.allow_attempt('login',$1) as ok",[buckets]);
                if (result.rows[0].ok) allowed++;
            }
            return allowed;
        }));
        assert.equal(attempts[0]+attempts[1],10);
    } finally {
        await first.end();
        await second.end();
    }
}

async function history(db,owner,headers) {
    await db.query(`insert into day_planner.notes(user_id,text)
        select $1,'History '||n from generate_series(1,1500) n`,[owner]);
    await db.query('analyze day_planner.notes');
    const plan = await db.query(`explain (analyze,format json)
        select id,text from day_planner.notes where user_id=$1 order by id limit 49`,[owner]);
    assert.match(JSON.stringify(plan.rows),/Index (Only )?Scan/);
    const ids = new Set();
    const start = performance.now();
    let cursor;
    const revision = await version(headers);
    do {
        const result = await handleDatabase(request('GET',undefined,headers,cursor ? '?after='+cursor : ''),'notes');
        assert.equal(result.status,200);
        const page = await result.json();
        assert.equal(page.version,revision);
        assert.ok(page.data.length<=48);
        for (const row of page.data) ids.add(row.id);
        cursor = page.next;
    } while (cursor);
    assert.equal(ids.size,1501);
    console.log('Indexed 1501-row history, 32 pages in',Math.round(performance.now()-start),'ms');
    const snapshot = await (await plannerSnapshot(request('GET',undefined,headers))).json();
    assert.equal(snapshot.version,revision);
    let page = snapshot.pages.notes;
    let count = 1;
    while (true) {
        for (const row of page.data) assert.ok(ids.delete(row.id));
        if (!page.next) break;
        const query = '?after=' + page.next + '&batch=1';
        const response = await handleDatabase(request('GET',undefined,headers,query),'notes');
        page = await response.json();
        assert.equal(page.version,revision);
        count++;
    }
    assert.equal(ids.size,0);
    assert.equal(count,3);
    console.log('Planner snapshot and two continuations matched all 1501 notes');
    await db.query("delete from day_planner.notes where user_id=$1 and text like 'History %'",[owner]);
}

export async function isolation(db,runtime,settings,direct) {
    Object.assign(process.env,settings,{NODE_ENV:'production'});
    const users = ['aaron','alice','bob'];
    const batches = [];
    for (const username of users) {
        const result = await register(request('POST',{ username,displayName:username,password }));
        assert.equal(result.status,201);
        batches.push((await result.json()).codes);
    }
    const clients = [];
    for (const name of users) clients.push(await signIn(undefined,name));
    const owners = (await db.query('select id from day_planner.users order by username')).rows.map(r=>r.id);
    const [firstUser,a,b] = clients;
    const peak = process.resourceUsage().maxRSS;
    const simultaneous = await Promise.all(Array.from({length:4},()=>login(request('POST',{
        username:'alice',password:randomToken(),
    }))));
    assert.ok(simultaneous.some(r=>r.status===401));
    assert.ok(simultaneous.some(r=>r.status===429));
    assert.ok(simultaneous.every(r=>[401,429].includes(r.status)));
    console.log('Concurrent password checks, worker peak RSS (MiB)',Math.round(peak/1024),
        'to',Math.round(process.resourceUsage().maxRSS/1024));
    const course = { ...subject, id: uuid() };
    const text = { ...book, id: uuid(), subject_id: course.id };
    const unit = { ...chapter, id: uuid(), subject_id: course.id };
    await crud(firstUser,'subjects','POST',course);
    await crud(firstUser,'books','POST',text);
    await crud(firstUser,'chapters','POST',unit);
    await crud(firstUser,'tasks','POST',{ ...task,id:uuid(),date:'2024-10-01',subject_id:course.id,
        book_id:text.id, chapter_id:unit.id });
    await crud(firstUser,'notes','POST',{ id:uuid(),text:'Practice questions',done:false });
    const baseline = await version(firstUser);
    assert.ok(baseline);
    for (const table of Object.keys(records)) {
        assert.equal((await crud(a,table)).length,0);
        const [foreign] = await crud(firstUser,table);
        assert.ok(foreign);
        assert.equal(await crud(a,table,'PATCH',foreign,409),null);
        assert.equal(await crud(a,table,'DELETE',position(foreign),409),null);
        await crud(a,table,'POST',{ ...records[table],user_id:owners[0] },400);
    }
    assert.equal(await version(firstUser),baseline);
    const saved = [{},{}];
    for (const [i,headers] of [a,b].entries()) {
        for (const [table,record] of Object.entries(records)) {
            const row = await crud(headers,table,'POST',record);
            const next = await crud(headers,table,'PATCH',{ ...row, ...(table==='notes' ? {text:'private'+i} : {}) });
            assert.deepEqual(await crud(headers,table,'PATCH',row,409),next);
            assert.deepEqual(await crud(headers,table,'DELETE',position(row),409),next);
            saved[i][table] = next;
        }
    }
    await reuse(db,runtime,clients,owners,direct);
    const before = await version(b);
    await history(db,owners[1],a);
    const writes = await Promise.all(['one','two'].map(text=>
        handleDatabase(request('PATCH',{...saved[0].notes,text},a),'notes')));
    assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
    const winner = (await writes.find(r=>r.status===200).json()).data;
    assert.deepEqual((await writes.find(r=>r.status===409).json()).data,winner);
    await crud(a,'notes','PATCH',{...winner,text:'private0'});
    await Promise.all(Array.from({length:24},async (_,i)=>{
        const [row] = await crud(i%2 ? b : a,'notes');
        assert.equal(row.text,'private'+i%2);
    }));
    const extra = await crud(a,'subjects','POST',{ ...subject,id:uuid(),name:'Next',sort_order:0 });
    await crud(a,'subjects','POST',{ ...subject,id:uuid(),name:'Last',sort_order:25 });
    const move = { item:position(extra),neighbor:position(saved[0].subjects),direction:extra.id<subject.id ? 1 : -1 };
    assert.equal((await reorderSubjects(request('POST',move,b))).status,409);
    const moves = await Promise.all([0,1].map(()=>reorderSubjects(request('POST',move,a))));
    assert.deepEqual(moves.map(r=>r.status).sort(),[200,409]);
    const ordered = (await crud(a,'subjects')).sort((l,r)=>l.sort_order-r.sort_order);
    assert.deepEqual(ordered.map(r=>r.sort_order),[0,1,2]);
    assert.equal(ordered[move.direction===1 ? 1 : 0].id,extra.id);
    assert.equal((await reorderSubjects(request('POST',move,a))).status,409);
    await crud(b,'books','POST',{...book,id:uuid(),subject_id:extra.id},422);
    await crud(a,'tasks','POST',{...task,id:uuid(),book_id:(await crud(firstUser,'books'))[0].id},422);
    await crud(a,'subjects','DELETE',position((await crud(a,'subjects')).find(s=>s.id===subject.id)),422);
    const archived = await crud(a,'subjects','PATCH',{...(await crud(a,'subjects')).find(s=>s.id===subject.id),
        archived_at:new Date().toISOString(), name:'Renamed',icon:'atom',color:'#123456'});
    await crud(a,'tasks','POST',{...task,id:uuid()},422);
    await crud(a,'subjects','PATCH',{...archived,archived_at:null});
    const sessions = await (await listSessions(request('GET',undefined,b))).json();
    assert.equal((await manageAccount(request('DELETE',{ currentPassword:password,
        sessionId:sessions.sessions[0].id },a),'revoke')).status,409);
    for (const table of Object.keys(records).reverse()) {
        for (const row of await crud(a,table)) await crud(a,table,'DELETE',position(row));
        assert.equal((await crud(a,table)).length,0);
        assert.deepEqual(await crud(b,table),[saved[1][table]]);
    }
    assert.equal(await version(b),before);
    assert.equal(await version(firstUser),baseline);
    const attempts = await Promise.all([0,1].map(()=>verifyCode(request('POST',{username:'bob',code:batches[2][0]}))));
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,400]);
    assert.equal((await manageAccount(request('DELETE',{ currentPassword:password,confirm:'DELETE',
        confirmUsername:'bob' },b),'delete')).status,200);
    assert.equal((await sessionStatus(request('GET',undefined,b))).status,401);
    assert.equal(await version(firstUser),baseline);
    console.log('Three-account CRUD, concurrent reads, rollback, timeout, session isolation and single-use recovery passed');
}
