import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { login } from '../src/lib/api-auth.js';
import { randomToken } from '../src/lib/auth-support.mjs';
import { configurationIssue, runtimeConfig } from '../src/lib/deployment.mjs';
import { request } from './fixture.mjs';

const settings = { PLANNER_SESSION_SECRET: randomToken(), PLANNER_MAINTENANCE: '0', PLANNER_SIGNUP_ENABLED: '0' };

test('configuration failures have fixed labels and still block access', () => {
    for (const [overrides, expected] of [
        [{ PLANNER_SESSION_SECRET: 'bad' }, 'INVALID_SESSION_SECRET'],
        [{ PLANNER_MAINTENANCE: 'false' }, 'INVALID_MAINTENANCE_FLAG'],
        [{ PLANNER_SIGNUP_ENABLED: '' }, 'INVALID_SIGNUP_FLAG'],
        [{ PLANNER_MAINTENANCE: '1', PLANNER_SIGNUP_ENABLED: '1' }, 'CONFLICTING_FLAGS'],
        [{ PLANNER_OWNER_URL: 'postgresql://postgres@localhost/postgres' }, 'OWNER_URL_IN_RUNTIME'],
        [{ NEXT_PUBLIC_SUPABASE_URL: 'private' }, 'PUBLIC_DATABASE_OR_PLANNER_VARIABLE'],
    ]) {
        const env = { ...settings, ...overrides };
        assert.equal(configurationIssue(env), expected);
        assert.throws(() => runtimeConfig(env));
    }
    assert.equal(configurationIssue({ ...settings, PLANNER_SITE_URL: 'https://example.org' }), null);
});

test('login logs only the failure stage and a safe category, keeping 503 responses generic', async t => {
    const original = process.env;
    process.env = { ...settings };
    t.after(() => { process.env = original; });
    const logs = [];
    t.mock.method(console, 'error', (...parts) => logs.push(parts));
    const failure = code => Object.assign(new Error('sensitive connection details'), { code, detail: 'private' });
    const connection = t.mock.method(Pool.prototype, 'connect', async () => { throw failure('28P01'); });
    const attempt = async (stage, reason) => {
        const response = await login(request('POST', { username: 'example', password: 'private input' }));
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), { error: 'Account service unavailable' });
        assert.deepEqual(logs.splice(0), [['Planner login unavailable', 'attempt-limit', stage, reason]]);
    };
    process.env.PLANNER_SESSION_SECRET = 'private';
    await attempt('application', 'INVALID_SESSION_SECRET');
    process.env.PLANNER_SESSION_SECRET = settings.PLANNER_SESSION_SECRET;
    process.env.PLANNER_DATABASE_URL = 'private invalid URL';
    await attempt('database-url', 'INVALID_DATABASE_URL');
    process.env.PLANNER_DATABASE_URL = 'postgresql://day_planner_v2:fixture@127.0.0.1:5432/postgres';
    await attempt('database-connect', 'DATABASE_PASSWORD');
    connection.mock.mockImplementation(async () => { throw failure('SELF_SIGNED_CERT_IN_CHAIN'); });
    await attempt('database-connect', 'TLS_CHAIN');
    const cleanup = [];
    connection.mock.mockImplementation(async () => ({
        async query(sql) {
            if (sql === 'rollback') cleanup.push(sql);
            if (sql.includes('runtime_status')) return { rows: [{ role: 'day_planner_v2', schema_version: 3 }] };
            if (sql.includes('allow_attempt')) throw failure('private unexpected code');
        },
        release(discard) { cleanup.push(discard); },
    }));
    process.env.PLANNER_MAINTENANCE = '1';
    await attempt('deployment-check', 'MAINTENANCE');
    process.env.PLANNER_MAINTENANCE = '0';
    await attempt('query', 'UNCLASSIFIED');
    assert.deepEqual(cleanup, ['rollback', false, 'rollback', false]);
});
