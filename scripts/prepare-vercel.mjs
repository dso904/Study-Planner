// Local Windows setup after the private planner upgrade. Never write credentials to disk.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { prompt, target } from './upgrade-empty.mjs';
import { MigrationGuard, requireCondition } from './migration-source.mjs';
import { RUNTIME_ROLE } from '../src/lib/deployment.mjs';

export function initialSettings(env, password, secret) {
    const { host, user } = target(env);
    requireCondition(/^[a-f0-9]{64}$/.test(password), 'Expected the one_time_password from rotate-login.sql');
    requireCondition(/^[a-f0-9]{64}$/.test(secret) && secret !== password, 'Expected a separate session secret value');
    const ref = user.slice('postgres.'.length);
    return {
        PLANNER_DATABASE_URL: `postgresql://${RUNTIME_ROLE}.${ref}:${password}@${host}:6543/postgres`,
        PLANNER_DATABASE_CA: env.PLANNER_DATABASE_CA,
        PLANNER_SESSION_SECRET: secret,
        PLANNER_MAINTENANCE: '1',
        PLANNER_SIGNUP_ENABLED: '0',
    };
}

export function checkRuntime(settings) {
    const checker = fileURLToPath(new URL('./check-config.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [checker, '--online'], {
        env: { SystemRoot: process.env.SystemRoot, ...settings },
        stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, timeout: 60000,
    });
    requireCondition(result.status === 0, 'Database checks failed. Keep Vercel maintenance on.');
}

async function main() {
    requireCondition(process.argv.length === 2 && !process.env.VERCEL && process.platform === 'win32' &&
        process.stdin.isTTY && process.stdout.isTTY, 'Run in a private Windows terminal without arguments');
    const env = parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8'));
    console.log('Supabase project', target(env).user.slice('postgres.'.length));
    console.log('Check the project ID before continuing. Press Ctrl+C to cancel.');
    const password = await prompt('SQL one_time_password (hidden): ', true);
    const secret = await prompt('PowerShell session secret, value only (hidden): ', true);
    const settings = initialSettings(env, password, secret);
    checkRuntime(settings);
    console.log('Checks passed. The URL contains a password. Use a private clipboard with history and sync off.');
    if (await prompt('Type COPY to copy PLANNER_DATABASE_URL, or Enter to finish: ') !== 'COPY') return;
    const copied = spawnSync(join(process.env.SystemRoot, 'System32', 'clip.exe'), [], {
        input: settings.PLANNER_DATABASE_URL, windowsHide: true, timeout: 5000,
    });
    requireCondition(copied.status === 0, 'Could not copy the URL');
    console.log('URL copied. Paste into the Production value for PLANNER_DATABASE_URL, then clear the clipboard.');
}

if (import.meta.main) main().catch(error => {
    console.error('Stopped.', error instanceof MigrationGuard ? error.message : 'Check the local configuration');
    process.exitCode = 1;
});
