import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { json } from './http.mjs';
import { database } from './supabase-server.js';
import { runtimeConfig } from './deployment.mjs';
import {
    allowed, cookie, cookieHash, digest, displayName, hashPassword, limited, newPassword,
    passwordWork, randomToken, readForm, unavailable, username,
} from './auth-support.mjs';

const registration = z.strictObject({ username, displayName, password: newPassword });
const recovery = z.strictObject({
    username,
    code: z.string().trim().toUpperCase().transform(s => s.replaceAll('-', ''))
        .pipe(z.string().regex(/^[A-F0-9]{32}$/)),
});
const reset = z.strictObject({ proof: z.string().regex(/^[a-f0-9]{64}$/), password: newPassword });
const codeDigest = code => digest('recovery-code:' + code.replaceAll('-', ''));
const grantDigest = (cookieDigest, proof) => digest('reset:' + cookieDigest + ':' + proof);
const resetCookie = 'planner-reset';

export function recoveryBatch() {
    const codes = Array.from({ length: 5 }, () =>
        randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g).join('-'));
    return { codes, hashes: codes.map(codeDigest) };
}

export async function register(request, connect = database) {
    const { data, error } = await readForm(request, registration);
    if (error) return error;
    const closed = () => json({ error: 'Registration is closed right now. Please try again later.' }, 403);
    try {
        if (!runtimeConfig().signup) return closed();
        const db = connect();
        if (!await allowed(db, request, 'register', data.username)) return limited();
        const verifier = await passwordWork(() => hashPassword(data.password));
        if (verifier instanceof Response) return verifier;
        const batch = recoveryBatch();
        const { rows } = await db.transaction(client => client.query(
            'select day_planner.register_account($1,$2,$3,$4) as created',
            [data.username, data.displayName, verifier, batch.hashes]), { signup: true });
        if (!rows[0]?.created) return json({ error: 'Choose another username' }, 409);
        return json({ ok: true, codes: batch.codes }, 201);
    } catch (failure) {
        if (failure.code === 'P0002') return closed();
        return unavailable();
    }
}

export async function verifyCode(request, connect = database) {
    const { data, error } = await readForm(request, recovery);
    if (error) return error;
    try {
        const db = connect();
        if (!await allowed(db, request, 'recover', data.username)) return limited();
        // A second tab replacing the cookie must never redirect an earlier
        // reset form to the wrong account. Keep proof in that tab's memory.
        const token = randomToken();
        const proof = randomToken();
        const { rows } = await db.query('select day_planner.consume_code($1,$2,$3) as accepted',
            [data.username, codeDigest(data.code), grantDigest(digest(token), proof)]);
        if (!rows[0]?.accepted) return json({ error: 'Invalid username or recovery code' }, 400);
        return json({ ok: true, proof }, 200, { 'Set-Cookie': cookie(resetCookie, token) });
    } catch {
        return unavailable();
    }
}

export async function resetPassword(request, connect = database) {
    const { data, error } = await readForm(request, reset);
    if (error) return error;
    const token = cookieHash(request, resetCookie);
    const invalid = () => json({ error: 'Start password recovery again' }, 400);
    if (!token) return invalid();
    try {
        const db = connect();
        if (!await allowed(db, request, 'reset', token)) return limited();
        const verifier = await passwordWork(() => hashPassword(data.password));
        if (verifier instanceof Response) return verifier;
        const batch = recoveryBatch();
        const { rows } = await db.query('select day_planner.finish_reset($1,$2,$3) as changed',
            [grantDigest(token, data.proof), verifier, batch.hashes]);
        if (!rows[0]?.changed) return invalid();
        return json({ ok: true, codes: batch.codes }, 200, { 'Set-Cookie': cookie(resetCookie) });
    } catch {
        return unavailable();
    }
}
