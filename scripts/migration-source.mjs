import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const collections = ['tasks', 'books', 'chapters', 'notes'];
const privateTables = [...collections, 'sessions', 'login_limits', 'state', 'unresolved_links'];
const shapes = {
    tasks: 'id title subject_id subject_name chapter_id book_id category priority status date start_time end_time notes is_backlog original_date time_spent created_at updated_at',
    books: 'id subject_id title author publisher sort_order created_at updated_at',
    chapters: 'id subject_id name status sort_order notes created_at updated_at',
    notes: 'id text done created_at updated_at',
    sessions: 'token_hash credential_id expires_at',
    login_limits: 'bucket started_at attempts',
    state: 'singleton revision',
    unresolved_links: 'task_id field original_value',
};
const types = {
    id: 'uuid', task_id: 'uuid', date: 'date', original_date: 'date', time_spent: 'int4',
    attempts: 'int4', sort_order: 'int4', revision: 'int8', singleton: 'bool',
    done: 'bool', is_backlog: 'bool', created_at: 'timestamptz', updated_at: 'timestamptz',
    started_at: 'timestamptz', expires_at: 'timestamptz',
};

export class MigrationGuard extends Error {}

export function requireCondition(ok, reason) {
    if (!ok) throw new MigrationGuard(reason);
}

// A dedicated owner connection is intentionally incompatible with the runtime URL.
export function migrationOptions(env) {
    const url = new URL(env.PLANNER_MIGRATION_URL);
    const host = url.hostname;
    const user = decodeURIComponent(url.username);
    const local = ['localhost', '127.0.0.1'].includes(host);
    const direct = /^db\.[a-z0-9]+\.supabase\.co$/.test(host);
    const pooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host);
    const port = Number(url.port || 5432);
    requireCondition(!env.VERCEL && ['postgres:', 'postgresql:'].includes(url.protocol) &&
        !url.search && !url.hash && url.pathname === '/postgres' && url.password &&
        (local ? user === 'postgres' : port === 5432 && (
            (direct && user === 'postgres') || (pooler && /^postgres\.[a-z0-9]+$/.test(user))
        )), 'Expected a local owner or a Supabase direct/session owner connection');
    const root = env.PLANNER_MIGRATION_CA_FILE;
    return {
        host, port, database: 'postgres', user, password: decodeURIComponent(url.password),
        ssl: local ? false : { rejectUnauthorized: true, ca: root ? readFileSync(root, 'utf8') : undefined },
        connectionTimeoutMillis: 12000, application_name: 'day-planner-migration',
    };
}

export async function identify(db) {
    const { rows: [info] } = await db.query(`
        select current_setting('server_version_num')::integer >= 150000 as supported,
            current_user = 'postgres' as owner,
            to_regnamespace('day_planner_source') is not null as staging,
            to_regnamespace('day_planner') is not null as private_schema,
            to_regclass('day_planner.deployment') is not null as installed,
            to_regrole('day_planner_v2') is not null as runtime,
            to_regrole('day_planner_app') is not null as legacy_role,
            array(select relname::text from pg_class where relnamespace = to_regnamespace('public')
                and relname = any($1::text[])) as public_tables`, [collections]);
    requireCondition(info.supported && info.owner && !info.staging, 'Unexpected owner, version or staging schema');
    const publicCount = info.public_tables.length;
    requireCondition(!publicCount || (!info.private_schema && publicCount === collections.length),
        'Partial or mixed planner copies');
    requireCondition(info.runtime === info.installed, 'Inconsistent installation marker and runtime role');
    if (info.installed) return 'installed';
    if (info.private_schema) return 'private';
    requireCondition(!info.legacy_role, 'Legacy role without an identified private installation');
    return publicCount ? 'public' : 'fresh';
}

export async function lockSource(db, source) {
    const schema = source === 'private' ? 'day_planner' : 'public';
    const tables = source === 'private' ? privateTables : collections;
    // Only fixed identifiers from this module enter SQL. Block writes during pg_dump.
    const targets = tables.map(t => schema + '.' + t).join(', ');
    await db.query('lock table ' + targets + ' in share mode');
    const { rows } = await db.query(`
        select c.relname, c.relkind, c.relispartition, c.relrowsecurity, c.relowner = current_user::regrole as owned,
            array(select polname::text from pg_policy where polrelid=c.oid) as policies,
            (select jsonb_object_agg(a.attname, t.typname) from pg_attribute a
                join pg_type t on t.oid = a.atttypid
                where a.attrelid=c.oid and a.attnum > 0 and not a.attisdropped) as columns,
            exists(select from pg_inherits where inhparent=c.oid or inhrelid=c.oid) as inherited
        from pg_class c where c.relnamespace=to_regnamespace($1)
            and (c.relname=any($2::text[]) or ($1='day_planner' and c.relkind in ('r','v','m','p','f')))`,
    [schema, tables]);
    requireCondition(rows.length === tables.length, 'Unexpected relations in planner schema');
    for (const row of rows) {
        const name = row.relname;
        requireCondition(tables.includes(name) && row.relkind === 'r' && row.owned &&
            !row.relispartition && !row.inherited, 'Unexpected ownership or relation type');
        if (name !== 'unresolved_links') {
            const expected = source === 'private' ? 'planner_runtime' : 'Require app secret';
            requireCondition(row.relrowsecurity && row.policies.length === 1 && row.policies[0] === expected,
                'Unrecognized legacy policy');
        }
        const expected = new Set(shapes[name].split(' '));
        for (const [column, type] of Object.entries(row.columns)) {
            const link = ['chapter_id', 'book_id'].includes(column) && source === 'private';
            requireCondition(expected.delete(column) && type === (link ? 'uuid' : types[column] || 'text'),
                'Unexpected legacy column');
        }
        if (name === 'tasks' && source === 'public') {
            expected.delete('time_spent');
            expected.delete('book_id');
        }
        requireCondition(!expected.size, 'Incomplete legacy table');
    }
    const { rows: [dependencies] } = await db.query(`
        select not exists (
            select from pg_trigger t join pg_class c on t.tgrelid=c.oid
            join pg_proc p on t.tgfoid=p.oid
            where not t.tgisinternal and c.relnamespace=to_regnamespace($1)
              and c.relname=any($2::text[]) and not (
                  (t.tgname='set_updated_at_' || c.relname and
                      (($1='public' and p.pronamespace='public'::regnamespace
                          and p.proname='update_updated_at_column')
                      or ($1='day_planner' and p.pronamespace=c.relnamespace and p.proname='stamp')))
                  or ($1='day_planner' and t.tgname='planner_revision'
                      and p.pronamespace=c.relnamespace and p.proname='bump_revision')
              )
        ) as known`, [schema, tables]);
    requireCondition(dependencies.known, 'Unexpected legacy trigger dependency');
    return targets;
}

// Do not pass secrets on the command line or inherit unrelated database settings.
// Restore into an empty, isolated database with source roles provisioned.
// Apply the optional dependency file first, then use pg_restore with
// --exit-on-error --single-transaction. Never use --clean on a live target.
export function backupSource(options, source, env) {
    const dir = env.PLANNER_BACKUP_DIR;
    requireCondition(dir && isAbsolute(dir), 'Provide an absolute, private backup directory');
    const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
    const base = realpathSync(dir);
    const path = relative(root, base);
    requireCondition(isAbsolute(path) || /^\.\.(?:[\\/]|$)/.test(path), 'Keep backups outside the repository');
    const destination = join(base, 'day-planner-' + Date.now());
    mkdirSync(destination, { mode: 0o700 });
    const archive = join(destination, 'before-upgrade.dump');
    const childEnv = {
        PATH: env.PATH, SystemRoot: env.SystemRoot, HOME: env.HOME, USERPROFILE: env.USERPROFILE,
        PGUSER: options.user, PGPASSWORD: options.password, PGDATABASE: options.database,
        PGHOST: options.host, PGPORT: String(options.port), PGCONNECT_TIMEOUT: '12',
        PGSSLMODE: options.ssl ? 'verify-full' : 'disable',
        PGSSLROOTCERT: env.PLANNER_MIGRATION_CA_FILE,
    };
    const run = (command, args) => {
        const result = spawnSync(command, args, { env: childEnv, windowsHide: true,
            timeout: 240000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        requireCondition(result.status === 0, command + ' failed');
        return result.stdout;
    };
    // Table-only dumps omit the original public timestamp trigger function.
    // Recreate that known dependency without archiving unrelated public data.
    if (source === 'public') {
        writeFileSync(join(destination, 'before-restore.sql'), `
            create function public.update_updated_at_column() returns trigger
            language plpgsql set search_path = pg_catalog, pg_temp as $$
            begin
                new.updated_at := now();
                return new;
            end $$;
        `, { mode: 0o600, flag: 'wx' });
    }
    const filters = source !== 'public' ? ['--schema=day_planner'] :
        collections.map(table => '--table=public.' + table);
    run('pg_dump', ['--no-password', '--format=custom', '--file', archive, ...filters]);
    const toc = run('pg_restore', ['--list', archive]);
    const schema = source !== 'public' ? 'day_planner' : 'public';
    const archived = source === 'installed' ?
        [...privateTables, 'users', 'subjects', 'recovery_codes', 'reset_grants', 'deployment'] :
        source === 'private' ? privateTables : collections;
    for (const table of archived) {
        requireCondition(toc.includes(' TABLE DATA ' + schema + ' ' + table + ' '), 'Incomplete archive');
    }
    console.log('Pre-upgrade archive saved under the configured private backup directory.');
}

export async function stageSource(db, source, targets) {
    await db.query('lock table ' + targets + ' in access exclusive mode');
    if (source === 'private') {
        await db.query('alter schema day_planner rename to day_planner_source');
    } else {
        await db.query('create schema day_planner_source');
        for (const table of collections) {
            await db.query('alter table public.' + table + ' set schema day_planner_source');
        }
    }
}

export async function retireSource(db, source) {
    // Reached only after reconciliation. No CASCADE, so unknown dependencies abort the upgrade.
    const tables = source === 'private' ? privateTables : collections;
    await db.query('drop table ' + tables.map(t => 'day_planner_source.' + t).join(', '));
    if (source === 'private') {
        await db.query('drop function day_planner_source.bump_revision(), day_planner_source.stamp()');
    }
    await db.query('drop schema day_planner_source');
}
