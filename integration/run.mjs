import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { cluster, pooled, run, connect } from './cluster.mjs';
import { sql, roles, password, migration } from '../tests/fixture.mjs';
import { hashPassword, randomToken } from '../src/lib/auth-support.mjs';

const verifier = await hashPassword(password);
const direct = process.argv.includes('--direct');
const sources = direct ? ['private'] : ['fresh','v2','public','private'];
const tables = ['notes','tasks','books','chapters'];

async function snapshot(db, schema) {
    const rows = {};
    for (const table of tables) {
        rows[table] = (await db.query(`select to_jsonb(t) as data from ${schema}.${table} t order by id`))
            .rows.map(r => r.data);
    }
    return rows;
}

async function restore({ root, options }, schema, expected) {
    const dir = join(root,readdirSync(root).find(name => name.startsWith('day-planner-')));
    const db = await connect({ ...options,database:'restored' });
    try {
        if (schema === 'public') await db.query(readFileSync(join(dir,'before-restore.sql'),'utf8'));
        run('pg_restore',['--exit-on-error','--single-transaction','--no-password','-d','restored',
            '-h',options.host,'-p',String(options.port),'-U',options.user,join(dir,'before-upgrade.dump')],
        { PGPASSWORD: options.password });
        assert.deepEqual(await snapshot(db,schema),expected);
    } finally {
        await db.end();
    }
}

async function exercise(source, local) {
    const { db, url, root } = local;
    if (source==='private') {
        await assert.rejects(connect({...local.options,ssl:{rejectUnauthorized:true}}),/SSL/);
    }
    const owner = { PLANNER_MIGRATION_URL:url, PLANNER_BACKUP_DIR:root, PLANNER_PASSWORD_HASH:verifier,
        PLANNER_SIGNUP_ENABLED:'0', PLANNER_MAINTENANCE:'1' };
    const migrate = mode => run(process.execPath,['scripts/migrate.mjs','--'+mode],owner);
    const schema = source === 'public' ? 'public' : 'day_planner';
    const mode = source === 'fresh' ? 'fresh' : 'upgrade';
    await db.query(roles);
    if (source==='v2') {
        await db.query(migration('001-accounts') + migration('002-planner') +
            "insert into day_planner.deployment(schema_version,source) values(2,'fresh');" +
            migration('003-isolation'));
        const status = migrate('status');
        assert.match(status,/version 2 maintenance true signup false/);
        owner.PLANNER_INSTALLATION_ID = status.split('Installation ')[1].split(' ')[0];
        assert.throws(()=>migrate('owner-access'),/update under maintenance/);
        migrate('update');
        migrate('update');
        assert.match(migrate('status'),/version 3 maintenance true signup false/);
        console.log('Intermediate schema update and retry passed');
        return;
    }
    let expected;
    if (source !== 'fresh') {
        await db.query(sql('tests/legacy-'+source));
        await db.query('create database restored');
        await db.query(`insert into ${schema}.notes(text) values ('legacy');
            insert into ${schema}.books(title,subject_id) values ('Book','maths');
            insert into ${schema}.chapters(name,subject_id) values ('Chapter','maths');
            insert into ${schema}.tasks(title,subject_id,subject_name,category,date,start_time,end_time,chapter_id,book_id)
            select 'Original','maths','Maths','lecture',date '2024-10-01','23:00','01:00',
                ${source === 'public' ? "'orphan', b.id::text" : 'c.id,b.id'}
            from ${schema}.books b cross join ${schema}.chapters c`);
        expected = await snapshot(db,schema);
        await db.query('begin; select pg_advisory_xact_lock(190713,2)');
        assert.throws(() => migrate(mode), /already in progress/);
        await db.query('rollback');
        assert.deepEqual(await snapshot(db,schema), expected);
    }
    assert.match(migrate('status'),new RegExp('Detected source: '+source));
    assert.throws(() => migrate(mode==='fresh' ? 'upgrade' : 'fresh'),/does not match/);
    migrate(mode);
    assert.match(migrate(mode),/already installed/);
    const status = migrate('status');
    assert.match(status,/version 3 maintenance true signup false/);
    assert.throws(() => migrate('owner-access'),/Wrong installation/);
    owner.PLANNER_INSTALLATION_ID = status.split('Installation ')[1].split(' ')[0];
    assert.throws(() => migrate('enable-signup'),/owner access/);
    if (expected) {
        await restore(local,schema,expected);
        const actual = await snapshot(db,'day_planner');
        const { rows:[admin] } = await db.query("select * from day_planner.users where username='admin'");
        assert.ok(admin.password_hash === verifier);
        for (const table of tables) {
            assert.equal(actual[table].length,expected[table].length);
            for (const [i,record] of actual[table].entries()) {
                assert.equal(record.user_id,admin.id);
                for (const [key,value] of Object.entries(expected[table][i])) {
                    if (key === 'subject_name' || key === 'subject_id') continue;
                    assert.deepEqual(record[key],value === 'orphan' ? null : value);
                }
            }
        }
        assert.equal(actual.books[0].subject_id,actual.tasks[0].subject_id);
        const archive = await db.query('select original_value from day_planner.unresolved_links');
        assert.deepEqual(archive.rows,source==='public' ? [{original_value:'orphan'}] : []);
    }
    const rotation = await db.query(sql('database/rotate-login'));
    const secret = rotation.flatMap(r => r.rows).find(row => row.one_time_password)?.one_time_password;
    assert.ok(/^[a-f0-9]{64}$/.test(secret));
    await db.query('grant select (password_hash) on day_planner.users to day_planner_v2');
    assert.throws(()=>migrate('owner-access'),/Unexpected planner privileges/);
    await db.query('revoke select (password_hash) on day_planner.users from day_planner_v2');
    await db.query('grant usage on schema day_planner to anon');
    assert.throws(()=>migrate('owner-access'),/Unexpected planner privileges/);
    await db.query('revoke usage on schema day_planner from anon');
    migrate('owner-access');
    migrate('enable-signup');
    console.log(source,'installation, controls and reconciliation passed',expected ? 'including pg_restore' : '');
    if (source !== 'private') return;
    const verify = async (runtime,endpoint) => {
        const settings = { PLANNER_SESSION_SECRET:randomToken(), PLANNER_DATABASE_URL:endpoint,
            PLANNER_MAINTENANCE:'0', PLANNER_SIGNUP_ENABLED:'1' };
        const probe = await connect(runtime);
        try {
            assert.equal((await probe.query('select * from day_planner.runtime_status()')).rows[0].schema_version,3);
        } finally {
            await probe.end();
        }
        const config = () => run(process.execPath,['scripts/check-config.mjs','--online'],settings);
        assert.doesNotMatch(config(),/FAIL/);
        migrate('maintenance');
        assert.throws(config);
        await assert.rejects(probeClosed(runtime),{code:'P0002'});
        migrate('owner-access');
        migrate('enable-signup');
        console.log(direct ? 'Direct connection only' : 'PgBouncer', 'restricted runtime checks passed');
        const { isolation } = await import('./isolation.mjs');
        await isolation(db,runtime,settings,direct);
        const { browserChecks } = await import('./browser.mjs');
        await browserChecks(db,settings,root);
    };
    if (direct) {
        await verify({ ...local.options,user:'day_planner_v2',password:secret },
            'postgresql://day_planner_v2:'+secret+'@127.0.0.1:'+local.options.port+'/postgres');
    } else await pooled(local,secret,verify);
}

async function probeClosed(runtime) {
    const db = await connect(runtime);
    try { await db.query('select day_planner.require_open(false)'); }
    finally { await db.end(); }
}

try {
    for (const source of sources) await cluster(local => exercise(source,local));
} catch (error) {
    if (error.stdout?.includes('FAIL')) console.error(error.stdout);
    // Never print driver diagnostics, connection strings, request headers or fixture credentials.
    console.error(error.code || error.name, error.stderr?.toString().slice(0,350).replaceAll(verifier,'[private]') ||
        error.message.split('\n')[0].replaceAll(verifier,'[private]').replaceAll(password,'[private]'));
    console.error(error.stack.split('\n').filter(line=>line.trim().startsWith('at ')).slice(0,6).join('\n'));
    process.exitCode = 1;
}
