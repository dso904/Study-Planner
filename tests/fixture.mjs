import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

export const migration = readFileSync(new URL('../supabase-scheme.sql', import.meta.url), 'utf8');
export const rotation = readFileSync(new URL('../database/rotate-login.sql', import.meta.url), 'utf8');

export async function fixture() {
    const db = await PGlite.create();
    await db.exec('create role anon; create role authenticated; create role service_role;');
    await db.exec(migration);
    await db.exec('set role day_planner_app');
    return db;
}
