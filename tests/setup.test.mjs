import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { operate, ownerOptions, runtimeUrl } from '../scripts/database.mjs';
import { connectionOptions } from '../src/lib/supabase-server.js';
import { randomToken, hashPassword } from '../src/lib/auth-support.mjs';
import { recoveryBatch } from '../src/lib/recovery.mjs';
import { roles, password } from './fixture.mjs';

test('setup accepts only loopback or the verified session pooler, and produces a separate runtime login', () => {
    const host = 'aws-0-test.pooler.supabase.com';
    const owner = ownerOptions(host, 'example', 'fixture');
    assert.equal(owner.ssl.rejectUnauthorized, true);
    assert.equal(owner.port, 5432);
    const key = randomToken();
    const runtime = connectionOptions(runtimeUrl(owner, key));
    assert.equal(runtime.user, 'day_planner_v2.example');
    assert.equal(runtime.password, key);
    assert.equal(runtime.port, 6543);
    assert.equal(runtime.ssl.rejectUnauthorized, true);
    for (const value of [host + '.example', host + ':6543', 'example.com', '127.0.0.2']) {
        assert.throws(() => ownerOptions(value, 'example', 'fixture'));
    }
    assert.throws(() => ownerOptions(host, 'example@other', 'fixture'));
    assert.throws(() => ownerOptions('127.0.0.1', '0', 'fixture'));
    const loopback = ownerOptions('127.0.0.1', '5432', 'fixture');
    assert.equal(connectionOptions(runtimeUrl(loopback, key)).ssl, false);
});

test('setup is atomic, refuses existing objects and checks the target and grants before opening', async t => {
    const db = await PGlite.create();
    t.after(() => db.close());
    const run = (command, id) => db.transaction(tx => operate({
        async query(text, params) {
            return params ? tx.query(text, params) : (await tx.exec(text)).at(-1);
        },
    }, command, id));
    await db.exec(roles + 'create schema day_planner; create table day_planner.keep_me(id int)');
    await assert.rejects(run('setup'), /already exists/);
    await db.exec('select * from day_planner.keep_me; drop table day_planner.keep_me; drop schema day_planner');
    await db.exec('create role day_planner_v2');
    await assert.rejects(run('setup'), /already exists/);
    await db.exec('drop role day_planner_v2');
    const initial = await run('setup');
    const id = initial.installation_id;
    assert.ok(initial.maintenance && !initial.signup_enabled);
    assert.match(initial.password, /^[a-f0-9]{64}$/);
    assert.equal((await db.query('select * from day_planner.users')).rows.length, 0);
    await assert.rejects(run('setup'), /already exists/);
    await assert.rejects(run('open', 'other'), /Wrong installation/);
    await assert.rejects(run('open'), /Wrong installation/);
    await db.exec('grant usage on schema day_planner to anon');
    await assert.rejects(run('open', id), /privileges/);
    await db.exec('revoke usage on schema day_planner from anon; grant select(password_hash) on day_planner.users to day_planner_v2');
    await assert.rejects(run('members', id), /privileges/);
    await db.exec('revoke select(password_hash) on day_planner.users from day_planner_v2');
    assert.equal((await run('status')).maintenance, true);
    assert.equal((await run('status')).password, undefined);
    const register = async name => db.transaction(async tx => {
        await tx.query('set local role day_planner_v2');
        return (await tx.query('select day_planner.register_account($1,$1,$2,$3) as created',
            [name, await hashPassword(password), recoveryBatch().hashes])).rows[0].created;
    });
    await run('members', id);
    await assert.rejects(run('rotate', id), /maintenance/);
    await assert.rejects(register('sam'), { code: 'P0002' });
    await run('open', id);
    assert.equal(await register('admin'), false);
    assert.equal(await register('sam'), true);
    assert.equal(await register('lee'), true);
    for (const table of ['tasks','books','chapters','subjects','notes']) {
        assert.equal((await db.query('select * from day_planner.' + table)).rows.length, 0);
    }
    assert.equal((await db.query('select * from day_planner.state')).rows.length, 2);
    assert.equal((await db.query('select * from day_planner.recovery_codes')).rows.length, 10);
    await run('maintenance', id);
    assert.notEqual((await run('rotate', id)).password, initial.password);
    assert.equal((await db.query('select * from day_planner.users')).rows.length, 2);
});
