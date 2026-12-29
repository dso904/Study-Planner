import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { login, logout, sessionStatus } from '../src/lib/api-auth.js';
import { idleSeconds, sessionHeader } from '../src/lib/session-policy.js';
import { makeVerifier, passwordDigest } from '../src/lib/password.mjs';
import { fixture, password } from './fixture.mjs';

const credentials = { username: 'alice', password };
let db, connect;
before(async () => { ({ db, connect } = await fixture()); });
after(async () => { await db?.close(); });

function request(method, headers = {}, body) {
    return new Request('https://planner.test/api/session', {
        method, headers: { 'Content-Type': 'application/json', origin: 'https://planner.test', ...headers },
        body: JSON.stringify(body),
    });
}
const check = async headers => {
    const response = await sessionStatus(request('GET', headers), false, connect);
    return response.ok ? response.json() : { error: response };
};
const renew = headers => sessionStatus(request('PATCH', headers), true, connect);
async function signIn(headers = {}) {
    const response = await login(request('POST', headers, credentials), connect);
    assert.equal(response.status, 200);
    const header = response.headers.get('set-cookie');
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/']) assert.ok(header.includes(flag));
    assert.match(header, /^__Host-planner=/);
    assert.doesNotMatch(header, /Max-Age|Expires/i);
    assert.match(response.headers.get('cache-control'), /no-store/);
    const { proof, remaining } = await response.json();
    assert.equal(remaining, idleSeconds);
    assert.ok(proof);
    return { cookie: header.split(';')[0], [sessionHeader]: proof };
}

test('legacy or missing cookies grant no access', async () => {
    for (const cookie of ['', 'dp-auth-session=dp-authenticated-v1']) {
        assert.equal((await check({ cookie })).error.status, 401);
    }
});

test('every database handler checks auth before querying the database', async () => {
    const routes = await import('../src/app/api/db/[table]/route.js');
    const { cookie } = await signIn();
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
        const response = await routes[method](request(method, { cookie }), { params: Promise.resolve({ table: 'tasks' }) });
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
    assert.equal((await check({ ...a, cookie: a.cookie + 'x' })).error.status, 401);
    const sessions = (await db.query('select * from day_planner.sessions')).rows;
    assert.ok(sessions.every(s=>s.expires_at-s.created_at===12*60*60*1000));
    assert.ok(sessions.every(s => s.token_hash !== a.cookie.split('=')[1]));
    const response = await logout(request('DELETE', a), connect);
    assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await check(a)).error.status, 401);
    assert.ok((await check(b)).version);
});

test('cookie, proof, and server record must match, including after another login', async () => {
    const first = await signIn();
    const latest = await signIn(first);
    const stale = { ...first, cookie: latest.cookie };
    assert.equal((await check({...latest,cookie:latest.cookie+'; '+latest.cookie})).error.status,401);
    for (const headers of [first, stale, { cookie: latest.cookie }, { [sessionHeader]: latest[sessionHeader] },
        { ...latest, [sessionHeader]: '9999999999999' + latest[sessionHeader].slice(13) }]) {
        assert.equal((await check(headers)).error.status, 401);
        assert.equal((await renew(headers)).status, 401);
    }
    const rejected = await logout(request('DELETE', stale), connect);
    assert.equal(rejected.status, 401);
    assert.equal(rejected.headers.get('set-cookie'), null);
    assert.ok((await check(latest)).version);
    assert.equal((await renew({ ...latest, origin: 'https://other.test' })).status, 403);
});

test('polling cannot renew idle sessions and only unexpired activity extends access', async t => {
    const session = await signIn();
    const expires = Number(session[sessionHeader].split('.')[0]);
    const now = t.mock.method(Date, 'now', () => expires - 5000);
    assert.equal((await check(session)).remaining, 5);
    const result = await (await renew(session)).json();
    assert.equal(result.remaining, idleSeconds);
    now.mock.mockImplementation(() => expires);
    assert.equal((await check(session)).error.status, 401);
    assert.equal((await renew(session)).status, 401);
    const updated = { ...session, [sessionHeader]: result.proof };
    assert.ok((await check(updated)).version);
    assert.equal((await logout(request('DELETE', session), connect)).status, 200);
    assert.equal((await check(updated)).error.status, 401);
});

test('renewal is capped at absolute database expiry', async () => {
    const session = await signIn();
    await db.exec("update day_planner.sessions set expires_at = now() + interval '30 seconds'");
    const result = await (await renew(session)).json();
    assert.ok(result.remaining > 0 && result.remaining <= 30);
    assert.equal(result.renewable, false);
    assert.ok((await check({ ...session, [sessionHeader]: result.proof })).version);
});

test('password rotation and expiry both invalidate a previously valid session', async () => {
    const cookie = await signIn();
    await db.query("update day_planner.users set password_hash=$1 where username='alice'",
        [await makeVerifier(passwordDigest(password))]);
    assert.equal((await check(cookie)).error.status, 401);
    const fresh = await signIn();
    await db.exec("update day_planner.sessions set created_at=now()-interval '1 hour',expires_at=now()");
    assert.equal((await check(fresh)).error.status, 401);
});

test('cross-origin mutations, oversized bodies and missing credentials fail closed', async () => {
    assert.equal((await logout(request('DELETE', { origin: 'https://other.test' }), connect)).status, 403);
    assert.equal((await login(request('POST', { 'sec-fetch-site': 'cross-site' }, credentials), connect)).status, 403);
    assert.equal((await login(request('POST', {}, { password: 'x'.repeat(8192) }), connect)).status, 413);
    const previous = process.env.PLANNER_SESSION_SECRET;
    delete process.env.PLANNER_SESSION_SECRET;
    assert.equal((await login(request('POST', {}, credentials), connect)).status, 503);
    process.env.PLANNER_SESSION_SECRET = previous;
});

test('the shared database rate limit applies before password verification', async () => {
    await db.query("update day_planner.login_limits set attempts=60,started_at=now() where action='login'");
    assert.equal((await login(request('POST', {}, credentials), connect)).status, 429);
});
