import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { idleSeconds, sessionHeader } from './session-policy.js';
import { json, readJson, sameOrigin } from './http.mjs';
import { checkPassword, validVerifier } from './password.mjs';
import { database } from './supabase-server.js';

const ttl = 12 * 60 * 60;
const production = () => process.env.NODE_ENV === 'production';
const cookieName = () => production() ? '__Host-planner' : 'planner-dev';
const digest = value => createHash('sha256').update(value).digest('hex');
// Keep these sessions separate from older cookie-only servers sharing the DB.
const credentialId = verifier => digest('planner-session-v2:' + verifier);
const unavailable = () => json({ error: 'Authentication unavailable' }, 503);
const unauthorized = () => json({ error: 'Please log in again' }, 401);
const forbidden = () => json({ error: 'Forbidden' }, 403);

function sessionCookie(token = '') {
    return `${cookieName()}=${token}; Path=/; HttpOnly; SameSite=Strict${token ? '' : '; Max-Age=0'}${production() ? '; Secure' : ''}`;
}

// The DB controls revocation and absolute expiry. A separate, signed idle
// deadline binds the tab to that cookie without storing another DB secret.
function signature(verifier, hash, until) {
    return createHmac('sha256', verifier).update(`planner-tab-v1:${hash}:${until}`).digest('hex');
}

function issueProof(verifier, hash, remaining) {
    const until = Date.now() + Math.floor(remaining * 1000);
    return `${until}.${signature(verifier, hash, until)}`;
}

function proofDeadline(request, verifier, hash) {
    if (!validVerifier(verifier)) return 0;
    const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(request.headers.get(sessionHeader));
    if (!match) return 0;
    const expected = signature(verifier, hash, match[1]);
    return timingSafeEqual(Buffer.from(expected), Buffer.from(match[2])) ? Number(match[1]) : 0;
}

function tokenHash(request) {
    const prefix = cookieName() + '=';
    const token = request.headers.get('cookie')?.split(';')
        .map(part => part.trim()).find(part => part.startsWith(prefix))?.slice(prefix.length);
    return token && /^[a-f0-9]{64}$/.test(token) ? digest(token) : null;
}

// The database serializes competing attempts, including requests on different Vercel workers.
async function allowAttempt(db, bucket, limit) {
    const result = await db.query(`
        insert into day_planner.login_limits as l (bucket, started_at, attempts)
        values ($1, now(), 1) on conflict (bucket) do update
        set attempts = case when l.started_at <= now() - interval '1 minute' then 1 else l.attempts + 1 end,
            started_at = case when l.started_at <= now() - interval '1 minute' then now() else l.started_at end
        returning attempts`, [bucket]);
    return result.rows[0].attempts <= limit;
}

let checking = false;
export async function login(request, connect = database) {
    if (!sameOrigin(request)) return forbidden();
    const verifier = process.env.PLANNER_PASSWORD_HASH;
    if (!validVerifier(verifier)) return unavailable();
    const { body, error } = await readJson(request, 4096);
    if (error) return error;
    if (typeof body.username !== 'string' || typeof body.password !== 'string' || !body.password) {
        return json({ error: 'Invalid credentials' }, 400);
    }
    const limited = delay => json({ error: 'Try again later' }, 429, { 'Retry-After': String(delay) });
    if (checking) return limited(1);
    checking = true;
    try {
        const db = connect();
        const ip = process.env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for') : null;
        const bucket = createHmac('sha256', verifier).update(ip || 'local').digest('hex');
        if (!await allowAttempt(db, 'account', 60) || !await allowAttempt(db, bucket, 10)) return limited(60);
        const valid = await checkPassword(body.password, verifier);
        if (!valid || body.username !== 'admin') return json({ error: 'Invalid credentials' }, 401);

        const token = randomBytes(32).toString('hex');
        await db.query(`with clean as (
                delete from day_planner.sessions where expires_at <= now() or token_hash = $4
            ), stale as (
                delete from day_planner.login_limits where started_at < now() - interval '1 hour' or bucket = $3
            )
            insert into day_planner.sessions (token_hash, credential_id, expires_at)
            values ($1, $2, now() + $5 * interval '1 second')`, [digest(token), credentialId(verifier), bucket, tokenHash(request), ttl]);
        return json({ ok: true, remaining: idleSeconds, proof: issueProof(verifier, digest(token), idleSeconds) },
            200, { 'Set-Cookie': sessionCookie(token) });
    } catch {
        return unavailable();
    } finally {
        checking = false;
    }
}

export async function verifyApiAuth(request, connect = database) {
    if (!sameOrigin(request)) return { error: forbidden() };
    const hash = tokenHash(request);
    if (!hash) return { error: unauthorized() };
    const verifier = process.env.PLANNER_PASSWORD_HASH;
    if (!validVerifier(verifier)) return { error: unavailable() };
    const until = proofDeadline(request, verifier, hash);
    if (until <= Date.now()) return { error: unauthorized() };
    try {
        const { rows } = await connect().query(`
            select revision::text as version, extract(epoch from expires_at - now())::float8 as remaining
            from day_planner.sessions cross join day_planner.state
            where token_hash = $1 and credential_id = $2 and expires_at > now() and singleton`,
        [hash, credentialId(verifier)]);
        const idle = (until - Date.now()) / 1000;
        if (!rows[0] || idle <= 0) return { error: unauthorized() };
        const { version, remaining } = rows[0];
        return { version, remaining: Math.min(remaining, idle), absoluteRemaining: remaining };
    } catch {
        return { error: unavailable() };
    }
}

// Only explicit activity renews the tab. Polling and syncing are read-only.
export async function renewSession(request, connect = database) {
    const auth = await verifyApiAuth(request, connect);
    if (auth.error) return auth.error;
    const remaining = Math.min(auth.absoluteRemaining, idleSeconds);
    const proof = issueProof(process.env.PLANNER_PASSWORD_HASH, tokenHash(request), remaining);
    return json({ ok: true, version: auth.version, remaining, proof, renewable: remaining < auth.absoluteRemaining });
}

export async function logout(request, connect = database) {
    if (!sameOrigin(request)) return forbidden();
    const hash = tokenHash(request);
    // An old tab must never revoke a newer login in another tab.
    if (hash && !proofDeadline(request, process.env.PLANNER_PASSWORD_HASH, hash)) return unauthorized();
    const headers = { 'Set-Cookie': sessionCookie() };
    try {
        if (hash) await connect().query('delete from day_planner.sessions where token_hash = $1', [hash]);
        return json({ ok: true }, 200, headers);
    } catch {
        return json({ error: 'Could not revoke session' }, 503, headers);
    }
}
