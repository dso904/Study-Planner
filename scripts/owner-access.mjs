// Local handoff for the single imported account. This cannot enable signup.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { Client } from 'pg';
import { runMigration } from './migrate.mjs';
import { MigrationGuard, requireCondition } from './migration-source.mjs';
import { prompt, target } from './upgrade-empty.mjs';
import { initialSettings, checkRuntime } from './prepare-vercel.mjs';

// Caller owns the transaction. Bind the installation ID to the original owner
// before invoking the same privilege and schema checks as the migration CLI.
export async function openImportedOwner(db, verifier) {
    await db.query("set local search_path = pg_catalog, pg_temp; set local lock_timeout = '10s'; set local statement_timeout = '30s'");
    const { rows: [lock] } = await db.query('select pg_try_advisory_xact_lock(190713, 2) as acquired');
    requireCondition(lock.acquired, 'Migration already in progress');
    await db.query('lock table day_planner.users in share mode');
    const { rows: [owner] } = await db.query(`
        select d.installation_id from day_planner.deployment d
        join day_planner.users u on u.id=d.imported_owner
        where d.singleton and d.source='private' and not d.signup_enabled
          and u.username='admin' and u.password_hash=$1 and u.account_status='active'
          and (select count(*) from day_planner.users)=1
        for update of d`, [verifier]);
    requireCondition(owner, 'Expected only the original admin account and closed registration');
    await runMigration(db, undefined, '--owner-access', { PLANNER_INSTALLATION_ID: owner.installation_id });
    const { rows: [status] } = await db.query(`
        select maintenance, signup_enabled from day_planner.deployment where installation_id=$1`,
    [owner.installation_id]);
    requireCondition(status?.maintenance === false && status.signup_enabled === false, 'Unexpected access settings');
}

async function main() {
    requireCondition(process.argv.length === 2 && !process.env.VERCEL && process.stdin.isTTY &&
        process.stdout.isTTY, 'Run in a private terminal with no arguments');
    const env = parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8'));
    const options = target(env);
    console.log('Supabase project', options.user.slice('postgres.'.length));
    console.log('Keep Vercel in maintenance. This enables existing-account login at the database only.');
    requireCondition(await prompt('If the project ID matches, type LOGIN: ') === 'LOGIN', 'Cancelled');
    const runtime = await prompt('SQL one_time_password (hidden): ', true);
    const secret = await prompt('PowerShell session secret, value only (hidden): ', true);
    const settings = initialSettings(env, runtime, secret);
    const password = await prompt('Supabase postgres database password used for the upgrade (hidden): ', true);
    requireCondition(password && password !== runtime && password !== secret, 'Expected the separate database owner password');
    const db = new Client({ ...options, password, application_name: 'day-planner-owner-access' });
    db.on('error', () => console.error('Connection interrupted. Keep Vercel maintenance on.'));
    try {
        await db.connect();
        const { rows: [before] } = await db.query('select maintenance, signup_enabled from day_planner.deployment where singleton');
        requireCondition(before && !before.signup_enabled, 'Expected closed registration');
        // Allow a retry after an interrupted post-commit check.
        settings.PLANNER_MAINTENANCE = before.maintenance ? '1' : '0';
        console.log('Checking the restricted database connection before opening access.');
        checkRuntime(settings);
        await db.query('begin');
        try {
            await openImportedOwner(db, env.PLANNER_PASSWORD_HASH);
            await db.query('commit');
        } catch (error) {
            await db.query('rollback').catch(() => {});
            throw error;
        }
    } finally {
        await db.end();
    }
    console.log('Verifying committed settings with the restricted database login.');
    checkRuntime({ ...settings, PLANNER_MAINTENANCE: '0' });
    console.log('Admin login ready. Signup OFF.');
}

if (import.meta.main) main().catch(error => {
    const reason = error instanceof MigrationGuard ? error.message :
        /^[A-Z0-9_]{5,32}$/.test(error.code) ? error.code : 'CHECK_CONFIGURATION_OR_CONNECTION';
    console.error('Stopped.', reason, 'Keep Vercel maintenance on.');
    process.exitCode = 1;
});
