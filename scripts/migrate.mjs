import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { verifyPrivileges } from './verify-privileges.mjs';
import { validVerifier } from '../src/lib/password.mjs';
import { SCHEMA_VERSION } from '../src/lib/deployment.mjs';
import {
    identify, migrationOptions, lockSource, backupSource, stageSource, retireSource, requireCondition, MigrationGuard,
} from './migration-source.mjs';

const env = process.env;
const command = process.argv[2];
const files = name => readFile(new URL('../database/' + name + '.sql', import.meta.url), 'utf8');
const controls = new Map([
    ['--maintenance', [true, false]],
    ['--owner-access', [false, false]],
    ['--enable-signup', [false, true]],
]);

async function installed(db) {
    const { rows: [info] } = await db.query(`
        select d.*, (select count(*) from day_planner.users where username='admin'
                and id is distinct from d.imported_owner) as conflicts,
            not exists (select from day_planner.users u left join day_planner.state s on u.id=s.user_id
                where s.user_id is null) as states_ready,
            not exists (select from pg_roles r where r.rolname='day_planner_v2'
                and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit or rolreplication
                    or exists (select from pg_auth_members where member=r.oid))) as restricted,
            (select count(*) from pg_class c where c.relnamespace='day_planner'::regnamespace
                and c.relname in ('tasks','notes','books','chapters','subjects','state')
                and c.relrowsecurity and c.relforcerowsecurity and exists (
                    select from pg_policy p where p.polrelid=c.oid and p.polname='owned_rows'
                        and not p.polpermissive)) as protected_count
        from day_planner.deployment d where singleton for update`);
    requireCondition([2, SCHEMA_VERSION].includes(info?.schema_version) && info.conflicts === '0' &&
        info.states_ready && info.restricted && info.protected_count === '6',
    'Inconsistent schema, account mapping or role');
    return info;
}

export async function runMigration(db, options, command, env) {
    await db.query("set local search_path = pg_catalog, pg_temp; set local lock_timeout = '10s'; set local row_security = on");
    const { rows: [lock] } = await db.query('select pg_try_advisory_xact_lock(190713, 2) as acquired');
    requireCondition(lock.acquired, 'Migration already in progress');
    const source = await identify(db);
    if (source === 'installed') {
        const info = await installed(db);
        if (command === '--update') {
            requireCondition(env.PLANNER_INSTALLATION_ID === info.installation_id, 'Wrong installation');
            if (info.schema_version === SCHEMA_VERSION) return;
            requireCondition(info.maintenance && !info.signup_enabled && env.PLANNER_MAINTENANCE === '1' &&
                env.PLANNER_SIGNUP_ENABLED === '0',
                'Close writes before updating');
            backupSource(options, 'installed', env);
            await db.query(await files('migrations/004-auth'));
            requireCondition((await installed(db)).schema_version === SCHEMA_VERSION, 'Upgrade incomplete');
            return;
        }
        requireCondition(info.schema_version === SCHEMA_VERSION ||
            command === '--status' || command === '--maintenance', 'Run --update under maintenance first');
        if (controls.has(command)) {
            requireCondition(env.PLANNER_INSTALLATION_ID === info.installation_id, 'Wrong installation');
            requireCondition(command !== '--enable-signup' || !info.maintenance, 'Open owner access first');
            if (command !== '--maintenance') {
                requireCondition(Object.values(await verifyPrivileges(db)).every(Boolean),
                    'Unexpected planner privileges. Keep maintenance enabled');
            }
            await db.query('update day_planner.deployment set maintenance=$1, signup_enabled=$2 where singleton',
                controls.get(command));
        } else if (command === '--status') {
            console.log('Installation', info.installation_id, 'version', info.schema_version,
                'maintenance', info.maintenance, 'signup', info.signup_enabled);
        } else {
            requireCondition((command === '--fresh') === (info.source === 'fresh'), 'Installation mode mismatch');
            console.log('Schema already installed. No changes requested.');
        }
        return;
    }

    if (command === '--status') {
        console.log('Detected source:', source);
        return;
    }
    const upgrade = source !== 'fresh';
    requireCondition(command === (upgrade ? '--upgrade' : '--fresh'), 'Command does not match the source');
    requireCondition(env.PLANNER_MAINTENANCE === '1' && env.PLANNER_SIGNUP_ENABLED === '0',
        'Close writes and signup before installation');
    if (upgrade) {
        requireCondition(validVerifier(env.PLANNER_PASSWORD_HASH), 'Missing original owner verifier');
        await db.query('set local row_security = off');
        const targets = await lockSource(db, source);
        backupSource(options, source, env);
        await stageSource(db, source, targets);
    }

    await db.query('set local row_security = on');
    await db.query(await files('migrations/001-accounts'));
    await db.query(await files('migrations/002-planner'));
    const owner = upgrade ? randomUUID() : null;
    await db.query(`insert into day_planner.deployment(schema_version, source, imported_owner)
        values (2,$1,$2)`, [source, owner]);
    if (upgrade) {
        await db.query(`insert into day_planner.users(id,username,display_name,password_hash)
            values ($1,'admin','Admin',$2)`, [owner, env.PLANNER_PASSWORD_HASH]);
        await db.query(await files('import-owner'));
    }
    await db.query(await files('migrations/003-isolation'));
    await db.query(await files('migrations/004-auth'));
    const info = await installed(db);
    requireCondition(info.schema_version === SCHEMA_VERSION &&
        info.imported_owner === owner && info.maintenance && !info.signup_enabled,
        'Invalid initial deployment state');
    if (upgrade) await retireSource(db, source);
    await db.query("notify pgrst, 'reload schema'");
}

async function main() {
    requireCondition(process.argv.length === 3 && ['--status','--fresh','--upgrade','--update', ...controls.keys()].includes(command),
        'Expected one migration mode');
    const options = migrationOptions(env);
    const db = new Client(options);
    try {
        await db.connect();
        await db.query('begin');
        try {
            await runMigration(db, options, command, env);
            await db.query('commit');
        } catch (error) {
            await db.query('rollback').catch(() => {});
            throw error;
        }
    } finally {
        await db.end();
    }
}

if (import.meta.main && (command === '--help' || !command)) {
    console.log(`npm run db:migrate -- <mode>
  --status         Identify the source or show installation ID, version and switches
  --fresh          Install an empty planner with registration closed
  --upgrade        Import one recognized public or private single-user planner
  --update         Upgrade an intermediate schema 2 installation to schema 3
  --maintenance    Close access and registration
  --owner-access   Enable existing accounts, keep registration closed
  --enable-signup  Allow registration after owner checks

Read DEPLOYMENT.md before use. Use a separate owner shell with PLANNER_MIGRATION_URL.
Set PLANNER_MAINTENANCE=1 and PLANNER_SIGNUP_ENABLED=0 for installation or upgrade.
Upgrade and update need PLANNER_BACKUP_DIR. Import needs the original PLANNER_PASSWORD_HASH.
Controls and update need PLANNER_INSTALLATION_ID. No .env file is loaded automatically.`);
    if (!command) process.exitCode = 1;
} else if (import.meta.main) main().then(() => console.log('Migration command complete.')).catch(error => {
    // Driver errors can contain secrets, table data or the full connection URL.
    const code = error instanceof MigrationGuard ? error.message :
        /^[0-9A-Z_]{5,24}$/.test(error.code) ? error.code : 'CONFIG_OR_PREFLIGHT';
    console.error('Migration stopped.', code, 'Check --status before retrying. Keep writes and signup closed.');
    process.exitCode = 1;
});
