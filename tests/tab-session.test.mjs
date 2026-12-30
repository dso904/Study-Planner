import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getProof, prepareReload, setProof, takeReloadProof } from '../src/lib/tab-session.js';
import { destroySession, monitorSession, workspacePath, verifyCredentials } from '../src/lib/auth.js';
import { idleSeconds, sessionHeader } from '../src/lib/session-policy.js';

test('only a prompt reload can consume the outgoing tab proof, once', t => {
    const storage = new Map();
    globalThis.sessionStorage = {
        setItem: (key, value) => storage.set(key, value),
        getItem: key => storage.get(key),
        removeItem: key => storage.delete(key),
    };
    t.after(() => {
        delete globalThis.sessionStorage;
        setProof('');
    });
    t.mock.method(Date, 'now', () => performance.timeOrigin);
    let type;
    t.mock.method(performance, 'getEntriesByType', () => [{ type }]);
    setProof('tab-key');
    assert.equal(storage.size, 0);
    for (type of ['navigate', 'back_forward', 'reload']) {
        prepareReload();
        assert.equal(takeReloadProof(), type === 'reload' ? 'tab-key' : '');
        assert.equal(takeReloadProof(), '');
        assert.equal(storage.size, 0);
    }
    Date.now.mock.mockImplementation(() => performance.timeOrigin - 60000);
    prepareReload();
    assert.equal(takeReloadProof(), '');
});

test('offline expiry clears private data and a failed logout cannot restore the tab', async t => {
    globalThis.window = new EventTarget();
    globalThis.document = new EventTarget();
    globalThis.requestAnimationFrame = callback => callback();
    t.after(() => {
        unsubscribe();
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.requestAnimationFrame;
    });
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (_, options) => {
        requests.push(options);
        if (options.method === 'DELETE') throw new TypeError('offline');
        if (options.method === 'POST') return Response.json({ ok: true, proof: 'valid' });
        const pages = Object.fromEntries(['subjects','tasks','notes','chapters','books'].map(table =>
            [table, { data: [], next: null }]));
        return Response.json({ ok: true, remaining: idleSeconds, account: { username: 'alice' }, version: '1', pages });
    });
    const unsubscribe = monitorSession();
    assert.equal(await verifyCredentials('alice', 'test'), true);
    const start = Date.now();
    t.mock.method(Date, 'now', () => start + idleSeconds * 1000 + 1);
    window.dispatchEvent(new Event('focus'));
    assert.equal(getProof(), '');
    assert.equal(requests.at(-1).method, 'DELETE');
    assert.equal(requests.at(-1).headers[sessionHeader], 'valid');
    assert.equal(await verifyCredentials('alice', 'test'), true);
    destroySession();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(getProof(), '');
    assert.deepEqual(requests.map(r => r.method), ['POST', 'GET', 'DELETE', 'POST', 'GET', 'DELETE']);
});

test('private return paths never navigate off-site', () => {
    for (const path of ['https://example.com', '//example.com', '/login', '/settings?redirect=x']) {
        assert.equal(workspacePath(path), '/planner');
    }
    assert.equal(workspacePath('/subjects'), '/subjects');
});
