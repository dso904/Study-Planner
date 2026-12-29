// Interactive, owner-only cutover for an empty private single-user planner.
// Never invoke this from a build or a server. The normal migrator still requires a dump.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseEnv } from 'node:util';
import { Client } from 'pg';
import { checkPassword, validVerifier } from '../src/lib/password.mjs';
import { SCHEMA_VERSION } from '../src/lib/deployment.mjs';
import { identify, lockSource, stageSource, requireCondition, MigrationGuard } from './migration-source.mjs';
import { verifyPrivileges } from './verify-privileges.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const sql = name => read('database/' + name + '.sql');

export function target(env) {
    const url = new URL(env.PLANNER_DATABASE_URL);
    const ref = /^day_planner_app\.([a-z0-9]+)$/.exec(url.username)?.[1];
    const ca = env.PLANNER_DATABASE_CA?.replaceAll('\\n', '\n');
    requireCondition(ref && ['postgresql:', 'postgres:'].includes(url.protocol) &&
        /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
        url.port === '6543' && url.pathname === '/postgres' && !url.search && !url.hash &&
        ca?.includes('-----BEGIN CERTIFICATE-----'), 'Check the old pooler settings and CA in .env.local');
    return {
        host: url.hostname, user: 'postgres.' + ref, database: 'postgres', port: 5432,
        ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 12000,
        application_name: 'day-planner-empty-upgrade',
    };
}

// The caller owns the transaction. Hold the source locks until all checks pass.
export async function upgradeEmpty(db, verifier) {
    requireCondition(validVerifier(verifier), 'Missing original owner verifier');
    await db.query("set local search_path = pg_catalog, pg_temp; set local lock_timeout = '10s'; set local statement_timeout = '45s'");
    const { rows: [lock] } = await db.query('select pg_try_advisory_xact_lock(190713, 2) as acquired');
    requireCondition(lock.acquired, 'Migration already in progress');
    requireCondition(await identify(db) === 'private', 'Expected an unmigrated private planner');
    await db.query('set local row_security = off');
    const tables = await lockSource(db, 'private');
    const { rows: [source] } = await db.query(`
        select to_regnamespace('day_planner_legacy_empty') is null
            and exists (select from pg_roles where rolname='day_planner_app'
                and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication or rolinherit))
            and (select nspowner = current_user::regrole from pg_namespace where nspname='day_planner') as recognized,
            not exists (select from day_planner.tasks)
            and not exists (select from day_planner.notes)
            and not exists (select from day_planner.books)
            and not exists (select from day_planner.chapters)
            and not exists (select from day_planner.unresolved_links) as empty`);
    requireCondition(source.recognized, 'Unexpected legacy schema or role');
    requireCondition(source.empty, 'Planner contains data. Use the regular upgrade with a backup');
    await stageSource(db, 'private', tables);
    await db.query('set local row_security = on');
    await db.query(sql('migrations/001-accounts'));
    await db.query(sql('migrations/002-planner'));
    await db.query(`insert into day_planner.deployment(schema_version,source,imported_owner)
        values (2,'private',gen_random_uuid())`);
    await db.query(`insert into day_planner.users(id,username,display_name,password_hash)
        select imported_owner,'admin','Admin',$1 from day_planner.deployment`, [verifier]);
    await db.query(sql('import-owner'));
    await db.query(sql('migrations/003-isolation'));
    await db.query(sql('migrations/004-auth'));

    // Keep the old schema inaccessible to both app roles, including old open connections.
    await db.query(`
        revoke all on schema day_planner_source from public, day_planner_app, day_planner_v2;
        revoke all on all tables in schema day_planner_source from public, day_planner_app, day_planner_v2;
        revoke all on all functions in schema day_planner_source from public, day_planner_app, day_planner_v2;
        alter schema day_planner_source rename to day_planner_legacy_empty`);
    const { rows: [result] } = await db.query(`
        select d.schema_version, d.maintenance, d.signup_enabled,
            u.username='admin' and u.password_hash=$1 and u.account_status='active' as owner_ready,
            not exists (select from pg_roles r where r.rolname in
                ('anon','authenticated','service_role','day_planner_app','day_planner_v2')
                and has_schema_privilege(r.oid,'day_planner_legacy_empty','USAGE,CREATE')) as legacy_closed,
            exists (select from pg_roles r where rolname='day_planner_v2'
                and not (rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit or rolreplication)
                and not exists (select from pg_auth_members where member=r.oid)) as restricted
        from day_planner.deployment d join day_planner.users u on u.id=d.imported_owner
        join day_planner.state s on s.user_id=u.id where singleton`, [verifier]);
    requireCondition(result?.schema_version === SCHEMA_VERSION && result.maintenance && !result.signup_enabled &&
        result.owner_ready && result.legacy_closed && result.restricted &&
        Object.values(await verifyPrivileges(db)).every(Boolean), 'Installation or permissions check failed');
    await db.query("notify pgrst, 'reload schema'");
}

export async function prompt(label, hidden = false) {
    const output = hidden ? new Writable({ write(_chunk, _encoding, done) { done(); } }) : process.stdout;
    const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
    try {
        requireCondition(process.stdin.isRaw, 'Use an interactive PowerShell terminal');
        if (hidden) process.stdout.write(label);
        const cancel = new AbortController();
        rl.once('SIGINT', () => cancel.abort());
        rl.once('close', () => cancel.abort());
        return await rl.question(hidden ? '' : label, { signal: cancel.signal });
    } finally {
        rl.close();
        if (hidden) process.stdout.write('\n');
    }
}

async function main() {
    requireCondition(process.argv.length === 2 && !process.env.VERCEL && process.stdin.isTTY &&
        process.stdout.isTTY, 'Run locally in an interactive terminal with no arguments');
    const env = parseEnv(read('.env.local'));
    const options = target(env);
    requireCondition(validVerifier(env.PLANNER_PASSWORD_HASH), 'Check PLANNER_PASSWORD_HASH in .env.local');
    console.log('Supabase project', options.user.slice('postgres.'.length));
    console.log('This upgrades the empty planner without an external backup. Access stays closed.');
    requireCondition(await prompt('If the project ID matches and old clients are closed, type UPGRADE: ') === 'UPGRADE',
        'Cancelled');
    const current = await prompt('Current planner password (hidden): ', true);
    requireCondition(current && await checkPassword(current, env.PLANNER_PASSWORD_HASH),
        'Planner password does not match the local verifier');
    const password = await prompt('Supabase database password (hidden): ', true);
    requireCondition(password, 'Missing database password');
    const db = new Client({ ...options, password });
    db.on('error', () => console.error('Connection interrupted. Check database status before retrying.'));
    try {
        await db.connect();
        await db.query('begin');
        try {
            await upgradeEmpty(db, env.PLANNER_PASSWORD_HASH);
            await db.query('commit');
        } catch (error) {
            await db.query('rollback').catch(() => {});
            throw error;
        }
        console.log('Upgrade complete. Admin preserved. Maintenance ON. Signup OFF.');
    } finally {
        await db.end();
    }
}

if (import.meta.main) main().catch(error => {
    const reason = error instanceof MigrationGuard ? error.message :
        /^[A-Z0-9_]{5,32}$/.test(error.code) ? error.code : 'CHECK_CONFIGURATION_OR_CONNECTION';
    console.error('Stopped.', reason);
    process.exitCode = 1;
});
