import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomToken, hashPassword } from '../src/lib/auth-support.mjs';
import { login } from '../src/lib/api-auth.js';
import { requireAvailable } from '../src/lib/deployment.mjs';
import { sessionHeader } from '../src/lib/session-policy.js';
import assert from 'node:assert/strict';

export const sql = file => readFileSync(new URL('../' + file + '.sql', import.meta.url), 'utf8');
export const migration = name => sql('database/migrations/' + name);
export const roles = 'create role anon; create role authenticated; create role service_role;';
export const password = 'test only ' + randomToken();
export function request(method, data, headers = {}, path = '') {
    return new Request('https://planner.test/api/' + path, {
        method, headers: { origin: 'https://planner.test', 'Content-Type': 'application/json', ...headers },
        body: typeof data === 'string' ? data : JSON.stringify(data),
    });
}

export async function signIn(connect, username = 'alice', secret = password, headers) {
    const response = await login(request('POST', { username, password: secret }, headers), connect);
    assert.equal(response.status, 200);
    const { proof } = await response.json();
    const cookie = response.headers.get('set-cookie').split(';')[0];
    return { cookie, [sessionHeader]: proof };
}

export async function fixture() {
    Object.assign(process.env, { PLANNER_SESSION_SECRET: randomToken(), PLANNER_MAINTENANCE: '0',
        PLANNER_SIGNUP_ENABLED: '1', NODE_ENV: 'production' });
    delete process.env.PLANNER_MIGRATION_URL;
    const db = await PGlite.create();
    await db.exec(roles + migration('001-accounts') + migration('002-planner') +
        "insert into day_planner.deployment(schema_version,source) values(2,'fresh');" +
        migration('003-isolation') + migration('004-auth') +
        'update day_planner.deployment set maintenance=false,signup_enabled=true;');
    await db.query(`insert into day_planner.users(username,display_name,password_hash)
        values ('alice','Alice',$1),('bob','Bob',$1)`, [await hashPassword(password)]);
    const transaction = (work, options) => db.transaction(async client => {
        await client.query('set local role day_planner_v2');
        await requireAvailable(client, options);
        return work(client);
    });
    const runtime = { transaction, query: (sql, params) => transaction(c => c.query(sql, params)) };
    return { db, connect: () => runtime };
}
