import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from 'jotai/vanilla';
import { getProof, prepareReload, setProof, takeReloadProof } from '../src/lib/tab-session.js';
import { destroySession, isAuthenticatedAtom, verifyCredentials } from '../src/lib/auth.js';
import { tasksAtom } from '../src/lib/atoms.js';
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
        if (options.method !== 'POST') throw new TypeError('offline');
        return Response.json({ ok: true, remaining: idleSeconds, proof: 'valid' });
    });
    const store = createStore();
    const subscribe = () => store.sub(isAuthenticatedAtom, () => {});
    let unsubscribe = subscribe();
    assert.equal(store.get(isAuthenticatedAtom), false);
    assert.equal(requests.length, 0);
    store.set(isAuthenticatedAtom, await verifyCredentials('admin', 'test'));
    store.set(tasksAtom, [{ id: 'private' }]);
    const start = Date.now();
    t.mock.method(Date, 'now', () => start + idleSeconds * 1000 + 1);
    window.dispatchEvent(new Event('focus'));
    assert.equal(store.get(isAuthenticatedAtom), false);
    assert.deepEqual(store.get(tasksAtom), []);
    assert.equal(getProof(), '');
    assert.equal(requests.at(-1).method, 'DELETE');
    assert.equal(requests.at(-1).headers[sessionHeader], 'valid');

    store.set(isAuthenticatedAtom, await verifyCredentials('admin', 'test'));
    destroySession();
    store.set(isAuthenticatedAtom, false);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(getProof(), '');
    unsubscribe();
    unsubscribe = subscribe();
    assert.equal(store.get(isAuthenticatedAtom), false);
    assert.deepEqual(requests.map(r => r.method), ['POST', 'DELETE', 'POST', 'DELETE']);
});
