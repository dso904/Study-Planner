import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migration, rotation } from './fixture.mjs';

test('legacy migration preserves records, archives invalid links and closes public access', async t => {
    const db = await PGlite.create();
    t.after(() => db.close());
    const original = migration.slice(migration.indexOf('CREATE TABLE IF NOT EXISTS day_planner.tasks'),
        migration.indexOf('alter table day_planner.tasks add column')).replaceAll('day_planner.', 'public.');
    await db.exec(original);
    await db.exec('create role anon; create role authenticated; create role service_role;');
    for (const table of ['tasks', 'books', 'chapters', 'notes']) {
        await db.exec(`alter table public.${table} enable row level security;
            grant all on public.${table} to anon;
            create policy "Require app secret" on public.${table} for all using (true)`);
    }
    await db.exec(`alter table public.tasks add column book_id text default '';
        insert into public.books(title,subject_id) values ('Book','maths');
        insert into public.tasks(title,date,subject_id,book_id,chapter_id)
        select 'Original',date '2024-10-01','maths',id::text,'orphan' from public.books;
        insert into public.notes(text) values ('Keep me');`);
    await db.exec(migration);
    await db.exec(migration);
    await db.exec(rotation);
    const rows = (await db.query('select * from day_planner.tasks')).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].title, 'Original');
    assert.ok(rows[0].book_id);
    assert.equal(rows[0].chapter_id, null);
    assert.equal((await db.query('select original_value from day_planner.unresolved_links')).rows[0].original_value, 'orphan');
    assert.equal((await db.query("select * from pg_policies where policyname = 'Require app secret'")).rows.length, 0);
    for (const role of ['anon', 'authenticated', 'service_role']) {
        await db.exec('set role ' + role);
        await assert.rejects(db.query('select * from day_planner.notes'), { code: '42501' });
        await db.exec('reset role');
    }
    await db.exec('set role day_planner_app');
    assert.equal((await db.query('select text from day_planner.notes')).rows[0].text, 'Keep me');
});
