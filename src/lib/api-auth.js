import { createHash, createHmac, randomBytes } from 'node:crypto';
import { json, readJson, sameOrigin } from './http.mjs';
import { checkPassword, validVerifier } from './password.mjs';
import { database } from './supabase-server.js';

const ttl = 12 * 60 * 60;
const production = () => process.env.NODE_ENV === 'production';
const cookieName = () => production() ? '__Host-planner' : 'planner-dev';
const digest = value => createHash('sha256').update(value).digest('hex');
const unavailable = () => json({ error: 'Authentication unavailable' }, 503);
const unauthorized = () => json({ error: 'Please log in again' }, 401);
const forbidden = () => json({ error: 'Forbidden' }, 403);

function sessionCookie(token = '') {
    return `${cookieName()}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? ttl : 0}${production() ? '; Secure' : ''}`;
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
            values ($1, $2, now() + $5 * interval '1 second')`, [digest(token), digest(verifier), bucket, tokenHash(request), ttl]);
        return json({ ok: true, remaining: ttl }, 200, { 'Set-Cookie': sessionCookie(token) });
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
    try {
        const { rows } = await connect().query(`
            select revision::text as version, extract(epoch from expires_at - now())::integer as remaining
            from day_planner.sessions cross join day_planner.state
            where token_hash = $1 and credential_id = $2 and expires_at > now() and singleton`,
        [hash, digest(verifier)]);
        return rows[0] ?? { error: unauthorized() };
    } catch {
        return { error: unavailable() };
    }
}

export async function logout(request, connect = database) {
    if (!sameOrigin(request)) return forbidden();
    const hash = tokenHash(request);
    const headers = { 'Set-Cookie': sessionCookie() };
    try {
        if (hash) await connect().query('delete from day_planner.sessions where token_hash = $1', [hash]);
        return json({ ok: true }, 200, headers);
    } catch {
        return json({ error: 'Could not revoke session' }, 503, headers);
    }
}
