import { test } from 'node:test';
import assert from 'node:assert/strict';
import { before, after } from 'node:test';
import { fixture, signIn, request as makeRequest } from './fixture.mjs';
import { connectionOptions } from '../src/lib/supabase-server.js';
import { handleDatabase, plannerSnapshot } from '../src/lib/database.mjs';
import { parseRecord } from '../src/lib/records.mjs';

const subject = { id: crypto.randomUUID(), name: 'Series', icon: 'atom', color: '#abcdef', sort_order: 0, archived_at: null };
const other = { ...subject, id: crypto.randomUUID(), name: 'Geometry', sort_order: 1 };
const task = {
    id: crypto.randomUUID(), subject_id: subject.id, title: 'Series', category: 'lecture',
    date: '2028-02-29', status: 'pending', priority: 'medium',
    start_time: '23:30', end_time: '01:15', updated_at: '2026-12-01T10:15:01.123456+00:00',
};

function request(method, body, query = '', type = 'application/json') {
    return makeRequest(method, body, { ...headers, 'Content-Type': type }, 'db/tasks' + query);
}

test('schemas cover all five tables and accept overnight tasks and subject-free others', () => {
    assert.deepEqual(parseRecord('subjects', 'POST', subject), subject);
    assert.equal(parseRecord('tasks', 'PATCH', task).subject_id, subject.id);
    assert.ok(parseRecord('tasks', 'POST', { ...task, subject_id: '', category: 'others' }));
    assert.ok(parseRecord('notes', 'POST', { id: task.id, text: 'Remember', done: false }));
    assert.ok(parseRecord('books', 'POST', { id: task.id, title: 'Book', subject_id: subject.id }));
    assert.ok(parseRecord('chapters', 'POST', { id: task.id, name: 'One', subject_id: subject.id, status: 'completed' }));
});

test('reject invalid data, unversioned edits, extra fields and invalid dates or times', () => {
    for (const patch of [
        { icon:'unknown' }, { color:'#123' }, { sort_order:-1 }, { user_id:crypto.randomUUID() },
        { name:' ' }, { name:'a\0b' }, { name:'b'.repeat(101) }, { archived_at:'tomorrow' },
    ]) assert.equal(parseRecord('subjects','POST',{...subject,...patch}),null);
    for (const patch of [
        { id: 'invalid' }, { status: 'unknown' }, { subject_id: 'unknown' }, { date: '2027-02-29' },
        { start_time: '24:60' }, { start_time: task.end_time }, { title: '   ' },
        { book_id: 5 }, { chapter_id: 'no' }, { priority: 'critical' }, { time_spent: -5 },
        { unexpected: true }, { updated_at: undefined }, { is_backlog: 'false' },
    ]) assert.equal(parseRecord('tasks', 'PATCH', { ...task, ...patch }), null);
    assert.equal(parseRecord('notes', 'DELETE', { id: task.id }), null);
});

test('invalid HTTP input never reaches storage', async () => {
    const db = {};
    for (const [req, status] of [
        [request('POST', '{'), 400], [request('POST', '[]'), 400],
        [request('DELETE', '{"id": 2}'), 400], [request('POST', '{}', '', 'text/plain'), 415],
        [request('POST', 'x'.repeat(65537)), 413],
        [request('GET', undefined, '?daysBack=-5'), 400],
        [request('GET', undefined, '?after=not-a-uuid'), 400],
        [request('GET', undefined, '?after=5&after=6'), 400],
        [request('GET', undefined, '?batch=1'), 400],
        [request('GET', undefined, '?after=' + task.id + '&batch=2'), 400],
    ]) assert.equal((await handleDatabase(req, 'tasks', db)).status, status);
    assert.equal((await handleDatabase(request('GET'), 'constructor', db)).status, 404);
});

let db, connect, headers;
before(async () => {
    ({ db, connect } = await fixture());
    headers = await signIn(connect);
    for (const data of [subject, other]) {
        const result = await handleDatabase(makeRequest('POST', data, headers), 'subjects', connect);
        assert.equal(result.status, 200);
    }
});
after(async () => { await db?.close(); });

test('the runtime cannot administer the schema, update the revision or inspect account credentials', async () => {
    for (const sql of ['create table day_planner.nope(id int)', 'update day_planner.state set revision=0',
        'select * from day_planner.users', 'truncate day_planner.tasks']) {
        await assert.rejects(connect().query(sql), { code: '42501' });
    }
});

test('paginated history includes old tasks and has stable cursors', async () => {
    await db.query("insert into day_planner.tasks(user_id,title,category,date) select (select id from day_planner.users where username='alice'),'History','others',date '2020-01-01' from generate_series(1,109)");
    let cursor, version;
    const ids = new Set();
    do {
        const response = await handleDatabase(request('GET', undefined, cursor ? '?after=' + cursor : ''), 'tasks', connect);
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control'), /no-store/);
        const page = await response.json();
        version ??= page.version;
        assert.equal(page.version, version);
        for (const row of page.data) ids.add(row.id);
        cursor = page.next;
    } while (cursor);
    assert.equal(ids.size, 109);
});

test('the initial planner confirms the session and returns owner-only first pages at one revision', async () => {
    const get = auth => plannerSnapshot(makeRequest('GET', undefined, auth, 'db/snapshot'), connect);
    const bob = await signIn(connect, 'bob');
    assert.equal((await get({ cookie: headers.cookie })).status, 401);
    assert.equal((await get({ ...headers, cookie: bob.cookie })).status, 401);
    assert.equal((await get({ ...headers, origin: 'https://other.test' })).status, 403);
    const empty = await (await get(bob)).json();
    assert.equal(empty.account.username, 'bob');
    assert.deepEqual(Object.keys(empty.pages).sort(), ['books', 'chapters', 'notes', 'subjects', 'tasks']);
    for (const page of Object.values(empty.pages)) assert.deepEqual(page, { data: [], next: null });

    const response = await get(headers);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /private, no-store/);
    const snapshot = await response.json();
    assert.equal(snapshot.account.username, 'alice');
    assert.equal(snapshot.proof, undefined);
    assert.equal(snapshot.pages.subjects.data.length, 2);
    assert.doesNotMatch(JSON.stringify(snapshot), /user_id|verifier|token_hash/);
    for (const [table, page] of Object.entries(snapshot.pages)) {
        const rows = [];
        let cursor;
        do {
            const individual = await handleDatabase(request('GET', undefined, cursor ? '?after=' + cursor : ''), table, connect);
            const result = await individual.json();
            assert.equal(result.version, snapshot.version);
            rows.push(...result.data);
            cursor = result.next;
        } while (cursor);
        assert.deepEqual(page, { data: rows, next: null });
    }
});

test('large multibyte notes fit the snapshot budget and continue without gaps', async () => {
    await db.query(`insert into day_planner.notes(user_id,text)
        select id,repeat('界',16000) from day_planner.users,generate_series(1,100) where username='alice'`);
    const response = await plannerSnapshot(request('GET'), connect);
    const { pages, version } = await response.json();
    let page = pages.notes;
    assert.ok(page.next && Buffer.byteLength(JSON.stringify(page.data)) <= 800000);
    const ids = new Set(page.data.map(row => row.id));
    while (page.next) {
        const continuation = await handleDatabase(request('GET', undefined, '?after=' + page.next + '&batch=1'), 'notes', connect);
        page = await continuation.json();
        assert.equal(page.version, version);
        assert.ok(Buffer.byteLength(JSON.stringify(page.data)) <= 4000000);
        for (const row of page.data) {
            assert.ok(!ids.has(row.id));
            ids.add(row.id);
        }
    }
    assert.equal(ids.size, 100);
});

async function write(method, fields, expected = 200) {
    const response = await handleDatabase(request(method, JSON.stringify(fields)), 'tasks', connect);
    assert.equal(response.status, expected);
    return (await response.json()).data;
}

test('server versions prevent stale writes, duplicate inserts and resurrection after deletion', async () => {
    const created = await write('POST', task);
    assert.notEqual(created.updated_at, task.updated_at);
    assert.equal(created.date, task.date);
    await write('POST', task, 409);
    const updated = await write('PATCH', { ...created, title: 'Changed' });
    assert.notEqual(updated.updated_at, created.updated_at);
    assert.deepEqual(await write('PATCH', created, 409), updated);
    await write('DELETE', { id: task.id, updated_at: created.updated_at }, 409);
    await write('DELETE', { id: task.id, updated_at: updated.updated_at });
    assert.equal(await write('PATCH', updated, 409), null);
});

test('link constraints reject subject mismatches, and deletion detaches the linked task', async () => {
    const id = crypto.randomUUID();
    await db.query("insert into day_planner.books(user_id,id,title,subject_id) select id,$1,'Book',$2 from day_planner.users where username='alice'", [id,subject.id]);
    await write('POST', { ...task, book_id: id, subject_id: other.id }, 422);
    const linked = await write('POST', { ...task, book_id: id });
    await db.query('delete from day_planner.books where id=$1', [id]);
    const current = await write('PATCH', linked, 409);
    assert.equal(current.book_id, null);
    assert.notEqual(current.updated_at, linked.updated_at);
});

test('storage errors are redacted', async () => {
    const failed = () => ({ transaction: async () => { throw new Error('private details'); } });
    const error = await handleDatabase(request('GET'), 'tasks', failed);
    assert.equal(error.status, 503);
    assert.doesNotMatch(await error.text(), /private details/);
});

test('hosted connections require the restricted role, verified TLS and a transaction pooler', () => {
    const url = 'postgresql://day_planner_v2.project:fixture@aws-0-region.pooler.supabase.com:6543/postgres';
    assert.equal(connectionOptions(url).ssl.rejectUnauthorized, true);
    assert.throws(() => connectionOptions(url + '?sslmode=disable'));
    assert.throws(() => connectionOptions(url.replace('day_planner_v2', 'postgres')));
    assert.throws(() => connectionOptions(url.replace('supabase.com', 'supabase.com.example')));
});
