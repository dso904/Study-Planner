import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atom, createStore } from 'jotai/vanilla';
import { getWeekDays, inWeek, formatTime } from '../src/lib/dates.js';
import { isBacklog, editTask } from '../src/lib/planner.mjs';
import { createSync } from '../src/lib/sync.mjs';

test('weeks contain seven local dates, including across the year boundary', () => {
    const start = '2026-12-28';
    for (const { date } of getWeekDays(start)) assert.ok(inWeek(date, start));
    assert.equal(inWeek('2026-12-27T23:59', start), false);
    assert.equal(inWeek('2027-01-04', start), false);
    assert.equal(formatTime('24:78'), '—');
    assert.equal(formatTime('00:00'), '12:00 AM');
});

test('completion, skipping and rescheduling resolve explicit backlog flags', () => {
    const task = { date: '2025-01-02', status: 'missed', is_backlog: true };
    assert.equal(editTask(task, { date: task.date, title: 'New title' }).is_backlog, true);
    assert.equal(editTask(task, { date: task.date }).is_backlog, false);
    for (const status of ['done', 'skipped']) {
        assert.equal(isBacklog({ ...task, status }, '2026-01-01'), false);
        assert.equal(editTask(task, { status }).is_backlog, false);
    }
    const next = editTask(task, { date: '2026-01-01' });
    assert.equal(next.status, 'pending');
    assert.equal(isBacklog(next, next.date), false);
    assert.equal(editTask(next, { date: '2026-02-01' }).original_date, task.date);
});

const item = { id: 'a', text: 'first', done: false, updated_at: 'v1' };

function setup(rows = [item], read) {
    const store = createStore();
    const target = atom(rows);
    const set = value => store.set(target, value);
    const requests = [];
    const errors = [];
    const sync = createSync({
        read: async () => ({ data: await read(), version: '1' }), report: (_, message) => errors.push(message),
        send: (table, method, body) => new Promise((resolve, reject) => {
            requests.push({ table, method, body, resolve, reject });
        }),
    });
    return {
        sync, requests, errors, set, rows: () => store.get(target),
        change: (action, patch) => sync.change('notes', set, 'a', action, patch),
    };
}

test('add, duplicate, fast edits and deletion serialize with the latest server version', async () => {
    const { sync, requests, rows, change } = setup([]);
    change('add', item);
    change('add', item);
    change('update', { text: 'edit' });
    change('update', n => ({ done: !n.done }));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, 'POST');
    assert.deepEqual(rows(), [{ ...item, text: 'edit', done: true }]);
    requests[0].resolve({ data: { ...item, updated_at: 'v2' } });
    await Promise.resolve();
    assert.equal(requests[1].method, 'PATCH');
    assert.deepEqual(requests[1].body, { ...rows()[0], updated_at: 'v2' });
    change('delete');
    change('update', { text: 'late edit' });
    assert.deepEqual(rows(), []);
    requests[1].resolve({ data: { ...item, updated_at: 'v3' } });
    await Promise.resolve();
    assert.equal(requests[2].method, 'DELETE');
    assert.deepEqual(requests[2].body, { id: item.id, updated_at: 'v3' });
    requests[2].resolve({ data: null });
    await sync.flush();
    assert.deepEqual(rows(), []);
    assert.equal(requests.length, 3);
});

test('failed writes roll back and conflicts adopt the remote version', async () => {
    const { sync, requests, rows, errors, change } = setup();
    change('delete');
    requests[0].reject(new Error('offline'));
    await sync.flush();
    assert.deepEqual(rows(), [item]);
    change('update', { text: 'local' });
    const remote = { ...item, text: 'remote' };
    requests[1].resolve({ conflict: 'changed', data: remote });
    await sync.flush();
    assert.deepEqual(rows(), [remote]);
    assert.deepEqual(errors, ['offline', 'changed']);
});

test('a late reload cannot resurrect a deletion, and duplicate loads share work', async () => {
    let complete;
    const { sync, requests, set, rows, change } = setup([item], () => new Promise(r => { complete = r; }));
    const load = sync.load({ notes: set });
    assert.equal(sync.load({ notes: set }), load);
    change('delete');
    requests[0].resolve({ data: null });
    await sync.flush();
    complete([item, { id: 'b' }]);
    await load;
    assert.deepEqual(rows(), [{ id: 'b' }]);
});

test('partial hydration failures preserve existing records and reject', async () => {
    const { sync, set, rows } = setup([item], async () => { throw new Error('offline'); });
    await assert.rejects(sync.load({ notes: set }), /load failed/);
    assert.deepEqual(rows(), [item]);
});

test('logout prevents late responses from repopulating the cleared store', async () => {
    const { sync, requests, set, rows, change } = setup();
    change('update', { text: 'edit' });
    const finish = sync.disconnect();
    set([]);
    requests[0].resolve({ data: item });
    await finish;
    assert.deepEqual(rows(), []);
});

test('reconnecting preserves an edit that was already in flight', async () => {
    const { sync, requests, set, rows, change } = setup([item], async () => [item, { id: 'b' }]);
    change('update', { text: 'unsynced' });
    await sync.load({ notes: set });
    assert.equal(rows()[0].text, 'unsynced');
    requests[0].resolve({ data: { ...item, text: 'unsynced', updated_at: 'v2' } });
    await sync.flush();
    assert.equal(rows()[0].updated_at, 'v2');
    assert.equal(rows()[1].id, 'b');
});

test('expiration cancels queued changes without affecting the next session', async () => {
    const { sync, requests, rows, set, change } = setup();
    change('update', { text: 'old' });
    change('delete');
    sync.reset();
    set([item]);
    change('update', { text: 'new' });
    requests[0].resolve({ data: item });
    requests[1].resolve({ data: { ...item, text: 'new' } });
    await sync.flush();
    assert.equal(rows()[0].text, 'new');
    assert.equal(requests.length, 2);
});

test('pages from different revisions are retried, then unchanged refreshes skip reads', async () => {
    const { rows, set } = setup([]);
    let calls = 0;
    const sync = createSync({
        read: async (_table, cursor) => {
            calls++;
            return cursor ? { version: '2', data: [{ id: 'z' }] }
                : { version: calls === 1 ? '1' : '2', data: [{ id: calls === 1 ? 'old' : 'a' }], next: 'a' };
        },
    });
    await sync.load({ notes: set });
    assert.equal(calls, 4);
    assert.deepEqual(rows().map(r => r.id), ['a', 'z']);
    await sync.refresh('2');
    assert.equal(calls, 4);
    await sync.refresh('3');
    assert.equal(calls, 6);
});

test('a failed table leaves the entire previous snapshot intact', async () => {
    const { rows, set } = setup();
    const sync = createSync({
        read: async table => {
            if (table === 'tasks') throw new Error('offline');
            return { data: [], version: '1' };
        },
    });
    await assert.rejects(sync.load({ notes: set, tasks: () => {} }));
    assert.deepEqual(rows(), [item]);
});
