import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { idleSeconds, sessionHeader } from './session-policy.js';
import { json, sameOrigin } from './http.mjs';
import { checkPassword } from './password.mjs';
import { database, databaseFailureStage } from './supabase-server.js';
import { configurationIssue } from './deployment.mjs';
import {
    cookie, cookieHash, currentPassword, digest, forbidden, loginAttempt,
    passwordWork, randomToken, readForm, sign, unauthorized, unavailable, username,
} from './auth-support.mjs';

const credentials = z.strictObject({ username, password: currentPassword });
const dummyVerifier = 'v1.' + randomToken().slice(0, 32) + '.' + randomToken();
const signature = (hash, until) => sign('planner-tab-v2:' + hash + ':' + until);

function proof(hash, until) {
    const deadline = Math.floor(until);
    return deadline + '.' + signature(hash, deadline);
}

function signedRequest(request) {
    if (!sameOrigin(request)) return { error: forbidden() };
    const hash = cookieHash(request);
    const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(request.headers.get(sessionHeader));
    if (!hash || !match) return { error: unauthorized() };
    const valid = timingSafeEqual(Buffer.from(signature(hash, match[1])), Buffer.from(match[2]));
    return valid ? { hash, until: Number(match[1]) } : { error: unauthorized() };
}

// Reject unauthenticated uploads before parsing a body, without reserving a
// pool connection. withSession repeats this check and validates the DB session.
export function sessionPrecheck(request) {
    try {
        const { error, until } = signedRequest(request);
        return error ?? (until <= Date.now() ? unauthorized() : null);
    } catch {
        return unavailable();
    }
}

// Only fixed categories are safe in function logs. A driver error can include
// the connection URL, query parameters, details of a row or the submitted data.
const loginFailures = new Map([
    ['28P01', 'DATABASE_PASSWORD'], ['28000', 'DATABASE_AUTH'],
    ['42501', 'DATABASE_PERMISSIONS'], ['P0002', 'DATABASE_CLOSED'],
    ['42P01', 'MISSING_TABLE'], ['42883', 'MISSING_FUNCTION'],
    ['53300', 'CONNECTION_LIMIT'], ['57014', 'QUERY_CANCELLED'], ['55P03', 'LOCK_TIMEOUT'],
    ['ENOTFOUND', 'DNS'], ['EAI_AGAIN', 'DNS'], ['ECONNREFUSED', 'CONNECTION_REFUSED'],
    ['ECONNRESET', 'CONNECTION_RESET'], ['ETIMEDOUT', 'CONNECTION_TIMEOUT'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'TLS_CHAIN'], ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'TLS_CHAIN'],
    ['UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'TLS_CHAIN'], ['CERT_HAS_EXPIRED', 'TLS_EXPIRED'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', 'TLS_HOST'],
]);

function reportLoginFailure(error, operation) {
    const stage = databaseFailureStage(error);
    const reason = configurationIssue() ?? loginFailures.get(error?.code) ??
        (stage === 'database-url' ? 'INVALID_DATABASE_URL' :
            process.env.PLANNER_MAINTENANCE === '1' ? 'MAINTENANCE' : 'UNCLASSIFIED');
    console.error('Planner login unavailable', operation, stage ?? 'application', reason);
}

export async function login(request, connect = database) {
    const { data, error } = await readForm(request, credentials);
    if (error) return error;
    let operation = 'attempt-limit';
    try {
        const db = connect();
        const account = await loginAttempt(db, request, data.username);
        if (account instanceof Response) return account;
        operation = 'password-check';
        const valid = await passwordWork(() => checkPassword(data.password, account?.verifier ?? dummyVerifier));
        if (valid instanceof Response) return valid;
        const invalid = () => json({ error: 'Invalid credentials' }, 401);
        if (!valid || !account) return invalid();

        operation = 'session-open';
        const token = randomToken();
        const hash = digest(token);
        const { rows } = await db.query('select day_planner.open_session($1,$2,$3,$4) as opened',
            [account.account_id, account.version, hash, cookieHash(request)]);
        if (!rows[0]?.opened) return invalid();
        return json({ ok: true, remaining: idleSeconds, proof: proof(hash, Date.now() + idleSeconds * 1000) },
            200, { 'Set-Cookie': cookie('planner', token) });
    } catch (failure) {
        reportLoginFailure(failure, operation);
        return unavailable();
    }
}

// The callback receives only a verified identity and the client carrying it.
// Database errors must escape the callback so transaction() rolls back first.
export async function withSession(request, work, connect = database, onFailure = unavailable) {
    try {
        const { hash, until, error } = signedRequest(request);
        if (error) return error;
        if (until <= Date.now()) return unauthorized();
        return await connect().transaction(async client => {
            const { rows: [bound] } = await client.query('select day_planner.bind_session($1) as id', [hash]);
            if (!bound?.id || until <= Date.now()) return unauthorized();
            return work(client, { userId: bound.id, hash, until });
        });
    } catch (error) {
        return onFailure(error);
    }
}

export function sessionStatus(request, renew = false, connect = database) {
    return withSession(request, async (client, auth) => {
        const started = Date.now();
        const { rows: [session] } = await client.query(`
            select revision::text as version, d.* from day_planner.state
            cross join day_planner.session_details() d where user_id=$1`, [auth.userId]);
        return sessionResponse(session, auth, started, renew);
    }, connect);
}

export function sessionResponse(session, auth, started, renew = false, pages) {
    const now = Date.now();
    if (!session || auth.until <= now) return unauthorized();
    const absolute = started + session.remaining * 1000;
    const until = Math.min(absolute, renew ? now + idleSeconds * 1000 : auth.until);
    if (until <= now) return unauthorized();
    return json({
        ok: true, version: session.version, remaining: (until - now) / 1000,
        renewable: until < absolute, proof: renew ? proof(auth.hash, until) : undefined,
        account: { username: session.username, displayName: session.display_name,
            needsCodes: session.needs_codes },
        pages,
    });
}

export async function logout(request, connect = database) {
    if (!sameOrigin(request)) return forbidden();
    if (!cookieHash(request)) return json({ ok: true });
    try {
        // A signed, expired proof can revoke only its own matching cookie.
        const { hash, error } = signedRequest(request);
        if (error) return error;
        await connect().query('select day_planner.close_session($1)', [hash]);
        return json({ ok: true }, 200, { 'Set-Cookie': cookie('planner') });
    } catch {
        return json({ error: 'Could not revoke session' }, 503, { 'Set-Cookie': cookie('planner') });
    }
}
