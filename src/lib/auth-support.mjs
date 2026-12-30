import { createHash, createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { json, readJson, sameOrigin } from './http.mjs';
import { makeVerifier, passwordDigest } from './password.mjs';

export const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_][a-z0-9_.-]{2,31}$/);
export const displayName = z.string().trim().min(1).max(100).refine(s => s.isWellFormed() && !/\p{Cc}/u.test(s));
export const currentPassword = z.string().min(1).max(4096).refine(s => s.isWellFormed());
// Count Unicode code points. Never trim, normalize or truncate a password.
export const newPassword = currentPassword.refine(s => {
    const length = Array.from(s).length;
    return length >= 15 && length <= 256 && s.trim().length > 0;
});

export const forbidden = () => json({ error: 'Forbidden' }, 403);
export const unauthorized = () => json({ error: 'Please log in again' }, 401);
export const unavailable = () => json({ error: 'Account service unavailable' }, 503);
export const limited = (delay = 60) => json({ error: 'Try again later' }, 429, { 'Retry-After': String(delay) });

export async function readForm(request, schema) {
    if (!sameOrigin(request)) return { error: forbidden() };
    const { body, error } = await readJson(request, 8192);
    if (error) return { error };
    const result = schema.safeParse(body);
    return result.success ? { data: result.data } : { error: json({ error: 'Check your account details' }, 400) };
}

export const randomToken = () => randomBytes(32).toString('hex');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const hashPassword = password => makeVerifier(passwordDigest(password));

export function sign(value) {
    const secret = process.env.PLANNER_SESSION_SECRET;
    if (!/^[a-f0-9]{64}$/.test(secret ?? '')) throw new Error('Missing session secret');
    return createHmac('sha256', Buffer.from(secret, 'hex')).update(value).digest('hex');
}

const cookieName = kind => process.env.NODE_ENV === 'production' ? '__Host-' + kind : kind + '-dev';
export function cookie(kind, token = '') {
    const lifetime = !token ? '; Max-Age=0' : kind === 'planner-reset' ? '; Max-Age=600' : '';
    return cookieName(kind) + '=' + token + '; Path=/; HttpOnly; SameSite=Strict' + lifetime +
        (process.env.NODE_ENV === 'production' ? '; Secure' : '');
}

export function cookieHash(request, kind = 'planner') {
    const prefix = cookieName(kind) + '=';
    const matches = request.headers.get('cookie')?.split(';').map(s => s.trim()).filter(s => s.startsWith(prefix));
    const token = matches?.length === 1 && matches[0].slice(prefix.length);
    return token && /^[a-f0-9]{64}$/.test(token) ? digest(token) : null;
}

// Commit each attempt independently so failed credentials and rolled-back
// account changes count across instances. Do not trust client-forwarded IPs.
function attemptBuckets(request, action, identifier) {
    const ip = process.env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for') : null;
    return ['global', 'address:' + (ip || 'local'), 'account:' + identifier]
        .map(key => sign('limit:' + action + ':' + key));
}

export async function allowed(db, request, action, identifier) {
    const { rows } = await db.query('select day_planner.allow_attempt($1,$2) as allowed',
        [action, attemptBuckets(request, action, identifier)]);
    return rows[0]?.allowed === true;
}

// Evaluate the limiter once, skip the lookup for denied requests and commit
// before scrypt. Keep the bigint credential version lossless through JSON.
export async function loginAttempt(db, request, handle) {
    const { rows: [attempt] } = await db.query(`
        with attempt as materialized (select day_planner.allow_attempt('login',$1) as allowed)
        select allowed, case when allowed then (
            select json_build_object('account_id', account_id, 'verifier', verifier, 'version', version::text)
            from day_planner.login_candidate($2)
        ) end as account from attempt`, [attemptBuckets(request, 'login', handle), handle]);
    return attempt.allowed ? attempt.account : limited();
}

// One in-flight scrypt operation per worker bounds peak memory. No database
// connection or transaction is held while deriving the key.
let busy = false;
export async function passwordWork(work) {
    if (busy) return limited(1);
    busy = true;
    try {
        return await work();
    } finally {
        busy = false;
    }
}

export async function candidate(db, handle) {
    const result = await db.query('select * from day_planner.login_candidate($1)', [handle]);
    return result.rows[0];
}
