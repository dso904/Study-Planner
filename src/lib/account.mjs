import { z } from 'zod';
import { withSession } from './api-auth.js';
import { database } from './supabase-server.js';
import { json } from './http.mjs';
import { checkPassword } from './password.mjs';
import { recoveryBatch } from './recovery.mjs';
import {
    allowed, candidate, cookie, currentPassword, displayName, hashPassword, limited, newPassword,
    passwordWork, readForm, unauthorized, unavailable, username,
} from './auth-support.mjs';

const sensitive = {
    password: z.strictObject({ currentPassword, newPassword })
        .refine(data => data.currentPassword !== data.newPassword),
    codes: z.strictObject({ currentPassword }),
    revoke: z.strictObject({ currentPassword, sessionId: z.guid() }),
    'sign-out-all': z.strictObject({ currentPassword }),
    delete: z.strictObject({ currentPassword, confirmUsername: username, confirm: z.literal('DELETE') }),
};

export async function changeName(request, connect = database) {
    const { data, error } = await readForm(request, z.strictObject({ displayName }));
    if (error) return error;
    return withSession(request, async client => {
        const { rows } = await client.query('select day_planner.change_name($1) as changed', [data.displayName]);
        return rows[0]?.changed ? json({ ok: true }) : unauthorized();
    }, connect);
}

export function listSessions(request, connect = database) {
    return withSession(request, async client => {
        const { rows } = await client.query('select * from day_planner.my_sessions()');
        return json({ ok: true, sessions: rows });
    }, connect);
}

export async function manageAccount(request, operation, connect = database) {
    if (!Object.hasOwn(sensitive, operation)) return json({ error: 'Unknown operation' }, 404);
    const { data, error } = await readForm(request, sensitive[operation]);
    if (error) return error;
    const identity = await withSession(request, async (client, auth) => {
        const { rows } = await client.query('select username from day_planner.session_details()');
        return rows.length ? { username: rows[0].username, id: auth.userId } : unauthorized();
    }, connect);
    if (identity instanceof Response) return identity;
    try {
        const db = connect();
        if (!await allowed(db, request, 'reauth', identity.id)) return limited();
        const account = await candidate(db, identity.username);
        if (account?.account_id !== identity.id) return unauthorized();
        const verified = await passwordWork(async () => {
            if (!await checkPassword(data.currentPassword, account.verifier)) return null;
            return { replacement: operation === 'password' ? await hashPassword(data.newPassword) : null };
        });
        if (verified instanceof Response) return verified;
        if (!verified || (operation === 'delete' && data.confirmUsername !== identity.username)) {
            return json({ error: 'Check the confirmation details' }, 403);
        }
        const batch = ['password','codes'].includes(operation) ? recoveryBatch() : null;
        return await withSession(request, async (client, auth) => {
            if (auth.userId !== identity.id) return unauthorized();
            const { rows } = await client.query(
                'select day_planner.manage_account($1,$2,$3,$4,$5) as changed',
                [operation, account.verifier, verified.replacement, batch?.hashes ?? null, data.sessionId ?? null]);
            if (!rows[0]?.changed) return json({ error: 'Account or session changed' }, 409);
            const signedOut = ['delete','password','sign-out-all'].includes(operation);
            return json({ ok: true, signedOut, codes: batch?.codes }, 200,
                signedOut ? { 'Set-Cookie': cookie('planner') } : {});
        }, connect);
    } catch {
        return unavailable();
    }
}
