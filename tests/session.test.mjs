import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { login, logout, verifyApiAuth } from '../src/lib/api-auth.js';
import { makeVerifier, passwordDigest } from '../src/lib/password.mjs';
import { fixture } from './fixture.mjs';

const credentials = { username: 'admin', password: randomBytes(24).toString('hex') };
let db;
const connect = () => db;
before(async () => {
    db = await fixture();
    process.env.PLANNER_PASSWORD_HASH = await makeVerifier(passwordDigest(credentials.password));
    process.env.NODE_ENV = 'production';
});
after(async () => { await db?.close(); });

function request(method, headers = {}, body) {
    return new Request('https://planner.test/api/session', {
        method, headers: { 'Content-Type': 'application/json', origin: 'https://planner.test', ...headers },
        body: JSON.stringify(body),
    });
}
const check = cookie => verifyApiAuth(request('GET', { cookie }), connect);
async function signIn() {
    const response = await login(request('POST', {}, credentials), connect);
    assert.equal(response.status, 200);
    const header = response.headers.get('set-cookie');
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/']) assert.ok(header.includes(flag));
    return header.split(';')[0];
}

test('legacy or missing cookies grant no access', async () => {
    for (const cookie of ['', 'dp-auth-session=dp-authenticated-v1']) {
        assert.equal((await check(cookie)).error.status, 401);
    }
});

test('every database handler checks auth before querying the database', async () => {
    const routes = await import('../src/app/api/db/[table]/route.js');
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
        const response = await routes[method](request(method), { params: Promise.resolve({ table: 'tasks' }) });
        assert.equal(response.status, 401);
    }
});

test('sessions are independent, hashed at rest and revoked on logout', async () => {
    const wrong = await login(request('POST', {}, { ...credentials, password: 'incorrect' }), connect);
    assert.equal(wrong.status, 401);
    assert.equal(wrong.headers.get('set-cookie'), null);
    const a = await signIn();
    const b = await signIn();
    assert.ok((await check(a)).version);
    assert.equal((await check(a + 'x')).error.status, 401);
    const sessions = (await db.query('select * from day_planner.sessions')).rows;
    assert.ok(sessions.every(s => s.token_hash !== a.split('=')[1]));
    const response = await logout(request('DELETE', { cookie: a }), connect);
    assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await check(a)).error.status, 401);
    assert.ok((await check(b)).version);
});

test('password rotation and expiry both invalidate a previously valid session', async () => {
    const cookie = await signIn();
    const previous = process.env.PLANNER_PASSWORD_HASH;
    process.env.PLANNER_PASSWORD_HASH = await makeVerifier(passwordDigest('different'));
    assert.equal((await check(cookie)).error.status, 401);
    process.env.PLANNER_PASSWORD_HASH = previous;
    await db.exec("reset role; update day_planner.sessions set expires_at = now(); set role day_planner_app");
    assert.equal((await check(cookie)).error.status, 401);
});

test('cross-origin mutations, oversized bodies and missing credentials fail closed', async () => {
    assert.equal((await logout(request('DELETE', { origin: 'https://other.test' }), connect)).status, 403);
    assert.equal((await login(request('POST', { 'sec-fetch-site': 'cross-site' }, credentials), connect)).status, 403);
    assert.equal((await login(request('POST', {}, { password: 'x'.repeat(4096) }), connect)).status, 413);
    const previous = process.env.PLANNER_PASSWORD_HASH;
    delete process.env.PLANNER_PASSWORD_HASH;
    assert.equal((await login(request('POST', {}, credentials), connect)).status, 503);
    process.env.PLANNER_PASSWORD_HASH = previous;
});

test('the shared database rate limit applies before password verification', async () => {
    await db.query("update day_planner.login_limits set attempts=60,started_at=now() where bucket='account'");
    assert.equal((await login(request('POST', {}, credentials), connect)).status, 429);
});
