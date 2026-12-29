import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migration, sql, roles } from './fixture.mjs';
import { identify, lockSource, stageSource, retireSource, migrationOptions } from '../scripts/migration-source.mjs';

test('owner tooling rejects runtime, forwarded, insecure and deployed connection settings', () => {
    const url = 'postgresql://postgres:fixture@db.example.supabase.co/postgres';
    assert.equal(migrationOptions({ PLANNER_MIGRATION_URL:url }).ssl.rejectUnauthorized, true);
    for (const value of [url+'?sslmode=disable', url.replace('postgres:', 'day_planner_v2:'),
        url.replace('.co/', '.co.example/'), url.replace('.co/', '.co:6543/')]) {
        assert.throws(() => migrationOptions({ PLANNER_MIGRATION_URL:value }));
    }
    assert.throws(() => migrationOptions({ PLANNER_MIGRATION_URL:url, VERCEL:'1' }));
});

for (const source of ['public', 'private']) {
    test(source + ' migration protects the source on failure and denies API roles', async t => {
        const db = await PGlite.create();
        t.after(() => db.close());
        await db.exec(roles);
        assert.equal(await identify(db), 'fresh');
        await db.exec(sql('tests/legacy-' + source));
        assert.equal(await identify(db), source);
        const table = source === 'public' ? 'public' : 'day_planner';
        await db.exec(source === 'public' ? 'create schema day_planner' : 'create table public.tasks(i int)');
        await assert.rejects(identify(db), /mixed/);
        await db.exec(source === 'public' ? 'drop schema day_planner' : 'drop table public.tasks');
        const upgrade = () => db.transaction(async client => {
            await client.exec('set local search_path=pg_catalog,pg_temp');
            const targets = await lockSource(client, source);
            await stageSource(client, source, targets);
            await client.exec(migration('001-accounts') + migration('002-planner') + `
                insert into day_planner.deployment(schema_version,source,imported_owner)
                    values (2,'${source}',gen_random_uuid());
                insert into day_planner.users(id,username,display_name,password_hash)
                    select imported_owner,'admin','Admin','v1.'||repeat('0',32)||'.'||repeat('1',64)
                    from day_planner.deployment;` + sql('database/import-owner') +
                migration('003-isolation') + migration('004-auth'));
            await retireSource(client, source);
        });
        await db.exec(`insert into ${table}.books(subject_id,title) values ('unknown','Book')`);
        await assert.rejects(upgrade(), /Unmapped legacy subject/);
        assert.equal(await identify(db),source);
        assert.equal((await db.query('select title from '+table+'.books')).rows[0].title,'Book');
        await db.exec('delete from '+table+'.books');
        if (source === 'public') {
            await db.exec(`insert into public.books(title,subject_id) values ('Book','maths');
                insert into public.tasks(title,date,subject_id,book_id,chapter_id)
                select 'Original',date '2024-10-01','maths',id::text,'orphan' from public.books;
                insert into public.notes(text) values ('Keep me');`);
        }
        await upgrade();
        assert.equal(await identify(db),'installed');
        const rows = (await db.query('select * from day_planner.tasks')).rows;
        assert.equal(rows.length, source === 'public' ? 1 : 0);
        if (rows.length) {
            assert.ok(rows[0].book_id);
            assert.equal(rows[0].chapter_id,null);
            assert.equal((await db.query('select original_value from day_planner.unresolved_links')).rows[0].original_value,'orphan');
        }
        assert.equal((await db.query("select * from pg_policies where policyname = 'Require app secret'")).rows.length, 0);
        for (const role of ['anon','authenticated','service_role', ...(source==='private' ? ['day_planner_app'] : [])]) {
            await db.exec('set role ' + role);
            await assert.rejects(db.query('select * from day_planner.notes'), { code: '42501' });
            await db.exec('reset role');
        }
    });
}
