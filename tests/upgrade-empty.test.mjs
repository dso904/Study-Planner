import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { target, upgradeEmpty } from '../scripts/upgrade-empty.mjs';
import { openImportedOwner } from '../scripts/owner-access.mjs';
import { identify } from '../scripts/migration-source.mjs';
import { roles, sql } from './fixture.mjs';

test('empty upgrade accepts only a legacy Supabase target and requires verified TLS', () => {
    const url = 'postgresql://day_planner_app.example:fixture@aws-0-test.pooler.supabase.com:6543/postgres';
    const env = { PLANNER_DATABASE_URL: url, PLANNER_DATABASE_CA: '-----BEGIN CERTIFICATE-----' };
    const options = target(env);
    assert.equal(options.user, 'postgres.example');
    assert.equal(options.port, 5432);
    assert.equal(options.ssl.rejectUnauthorized, true);
    assert.equal(options.password, undefined);
    for (const value of [url + '?sslmode=disable', url.replace('.com:', '.com.example:'),
        url.replace('day_planner_app', 'day_planner_v2'), url.replace('6543', '5432')]) {
        assert.throws(() => target({ ...env, PLANNER_DATABASE_URL: value }));
    }
    assert.throws(() => target({ PLANNER_DATABASE_URL: url }));
});

test('empty upgrade fails closed, preserves admin and isolates the retired schema', async t => {
    // pg returns bigint (including count(*)) as text.
    const db = await PGlite.create({ parsers: { 20: String } });
    t.after(() => db.close());
    const verifier = 'v1.' + '0'.repeat(32) + '.' + '1'.repeat(64);
    // Match pg's simple query protocol for multi-statement SQL files.
    const run = (operation, hash = verifier) => db.transaction(tx => operation({
        async query(text, params) {
            return params ? tx.query(text, params) : (await tx.exec(text)).at(-1);
        },
    }, hash));
    const upgrade = () => run(upgradeEmpty);
    await db.exec(roles);
    await assert.rejects(upgrade(), /unmigrated private/);
    await db.exec(sql('tests/legacy-private'));
    await db.exec("insert into day_planner.notes(text) values ('Keep')");
    await assert.rejects(upgrade(), /contains data/);
    assert.equal((await db.query('select text from day_planner.notes')).rows[0].text, 'Keep');
    await db.exec(`delete from day_planner.notes;
        insert into day_planner.unresolved_links values (gen_random_uuid(), 'book_id', 'Keep')`);
    await assert.rejects(upgrade(), /contains data/);
    await db.exec('delete from day_planner.unresolved_links; grant usage on schema day_planner to anon');
    await assert.rejects(upgrade(), /permissions check/);
    assert.equal(await identify(db), 'private');
    await db.exec('revoke usage on schema day_planner from anon');
    await upgrade();
    assert.equal(await identify(db), 'installed');
    assert.deepEqual((await db.query(`
        select username,password_hash,maintenance,signup_enabled,schema_version
        from day_planner.users join day_planner.deployment on id=imported_owner`)).rows, [{
        username: 'admin', password_hash: verifier, maintenance: true, signup_enabled: false, schema_version: 3,
    }]);
    assert.equal((await db.query('select * from day_planner.subjects')).rows.length, 5);
    for (const role of ['day_planner_app','day_planner_v2','anon','authenticated','service_role']) {
        await db.exec('set role ' + role);
        await assert.rejects(db.query('select * from day_planner_legacy_empty.sessions'), { code: '42501' });
        await db.exec('reset role');
    }
    await assert.rejects(upgrade(), /unmigrated private/);
    await assert.rejects(run(openImportedOwner, verifier.replace('0','2')), /original admin/);
    await db.query("insert into day_planner.users(username,display_name,password_hash) values ('other','Other',$1)", [verifier]);
    await assert.rejects(run(openImportedOwner), /original admin/);
    await db.exec("delete from day_planner.users where username='other'; grant select on day_planner.users to day_planner_v2");
    await assert.rejects(run(openImportedOwner), /Unexpected planner privileges/);
    assert.equal((await db.query('select maintenance from day_planner.deployment')).rows[0].maintenance, true);
    await db.exec('revoke select on day_planner.users from day_planner_v2');
    await run(openImportedOwner);
    await run(openImportedOwner);
    assert.deepEqual((await db.query('select maintenance,signup_enabled from day_planner.deployment')).rows,
        [{ maintenance: false, signup_enabled: false }]);
    await db.exec('update day_planner.deployment set signup_enabled=true');
    await assert.rejects(run(openImportedOwner), /closed registration/);
});
