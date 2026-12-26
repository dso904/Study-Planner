import { test } from 'node:test';
import assert from 'node:assert/strict';
import { before, after } from 'node:test';
import { fixture } from './fixture.mjs';
import { connectionOptions } from '../src/lib/supabase-server.js';
import { handleDatabase } from '../src/lib/database.mjs';
import { parseRecord } from '../src/lib/records.mjs';

const task = {
    id: crypto.randomUUID(), subject_id: 'maths', title: 'Series', category: 'lecture',
    date: '2028-02-29', status: 'pending', priority: 'medium',
    start_time: '23:30', end_time: '01:15', updated_at: '2026-12-01T10:15:01.123456+00:00',
};

function request(method, body, query = '', type = 'application/json') {
    return new Request('https://planner.test/api/db/tasks' + query, {
        method, headers: { 'Content-Type': type }, body,
    });
}

test('schemas cover all four tables and accept overnight tasks and subject-free others', () => {
    assert.equal(parseRecord('tasks', 'PATCH', task).subject_name, 'Maths');
    assert.ok(parseRecord('tasks', 'POST', { ...task, subject_id: '', category: 'others' }));
    assert.ok(parseRecord('notes', 'POST', { id: task.id, text: 'Remember', done: false }));
    assert.ok(parseRecord('books', 'POST', { id: task.id, title: 'Book', subject_id: 'physics' }));
    assert.ok(parseRecord('chapters', 'POST', { id: task.id, name: 'One', subject_id: 'physics', status: 'completed' }));
});

test('reject invalid data, unversioned edits, extra fields and invalid dates or times', () => {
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
    ]) assert.equal((await handleDatabase(req, 'tasks', db)).status, status);
    assert.equal((await handleDatabase(request('GET'), 'constructor', db)).status, 404);
});

let db;
before(async () => { db = await fixture(); });
after(async () => { await db?.close(); });

test('the runtime cannot administer the schema, update the revision or inspect link archives', async () => {
    for (const sql of ['create table day_planner.nope(id int)', 'update day_planner.state set revision=0',
        'select * from day_planner.unresolved_links', 'truncate day_planner.tasks']) {
        await assert.rejects(db.query(sql), { code: '42501' });
    }
});

test('paginated history includes old tasks and has stable cursors', async () => {
    await db.query("insert into day_planner.tasks(title,date) select 'History',date '2020-01-01' from generate_series(1,109)");
    let cursor, version;
    const ids = new Set();
    do {
        const response = await handleDatabase(request('GET', undefined, cursor ? '?after=' + cursor : ''), 'tasks', db);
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

async function write(method, fields, expected = 200) {
    const response = await handleDatabase(request(method, JSON.stringify(fields)), 'tasks', db);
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
    await db.query("insert into day_planner.books(id,title,subject_id) values ($1, 'Book', 'maths')", [id]);
    await write('POST', { ...task, book_id: id, subject_id: 'biology' }, 422);
    const linked = await write('POST', { ...task, book_id: id });
    await db.query('delete from day_planner.books where id=$1', [id]);
    const current = await write('PATCH', linked, 409);
    assert.equal(current.book_id, null);
    assert.notEqual(current.updated_at, linked.updated_at);
});

test('storage errors are redacted', async () => {
    const failed = { query: async () => { throw new Error('private details'); } };
    const error = await handleDatabase(request('GET'), 'tasks', failed);
    assert.equal(error.status, 503);
    assert.doesNotMatch(await error.text(), /private details/);
});

test('hosted connections require the restricted role, verified TLS and a transaction pooler', () => {
    const url = 'postgresql://day_planner_app.project:fixture@aws-0-region.pooler.supabase.com:6543/postgres';
    assert.equal(connectionOptions(url).ssl.rejectUnauthorized, true);
    assert.throws(() => connectionOptions(url + '?sslmode=disable'));
    assert.throws(() => connectionOptions(url.replace('day_planner_app', 'postgres')));
    assert.throws(() => connectionOptions(url.replace('supabase.com', 'supabase.com.example')));
});
