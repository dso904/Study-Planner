import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { Client } from 'pg';
import { SCHEMA_VERSION, RUNTIME_ROLE } from '../src/lib/deployment.mjs';
import { verifyPrivileges } from './verify-privileges.mjs';

async function prompt(label, hidden = false) {
    const output = hidden ? new Writable({ write(_chunk, _encoding, done) { done(); } }) : process.stdout;
    const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
    try {
        requireCondition(process.stdin.isRaw, 'Use an interactive terminal');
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

class SetupError extends Error {}
function requireCondition(ok, message) {
    if (!ok) throw new SetupError(message);
}

const sql = name => readFileSync(new URL('../database/' + name + '.sql', import.meta.url), 'utf8');
const controls = new Map([
    ['maintenance', [true, false]],
    ['members', [false, false]],
    ['open', [false, true]],
]);
const commands = ['setup', 'status', 'rotate', ...controls.keys()];

export function ownerOptions(host, project, password, ca) {
    const local = host === '127.0.0.1';
    requireCondition(!process.env.VERCEL && password && (local ?
        /^\d+$/.test(project) && +project > 0 && +project <= 65535 :
        /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host) && /^[a-z0-9]+$/.test(project)),
    'Check the shared pooler host, project reference and database password.');
    return {
        host, port: local ? Number(project) : 5432, user: local ? 'postgres' : 'postgres.' + project,
        database: 'postgres', password, ssl: local ? false : { rejectUnauthorized: true, ca },
        connectionTimeoutMillis: 12000, application_name: 'study-planner-setup',
    };
}

export function runtimeUrl(options, password) {
    const hosted = options.host !== '127.0.0.1';
    const user = RUNTIME_ROLE + (hosted ? options.user.slice('postgres'.length) : '');
    return 'postgresql://' + user + ':' + password + '@' + options.host + ':' + (hosted ? 6543 : options.port) + '/postgres';
}

// The caller keeps this whole operation in one transaction.
export async function operate(db, command, expectedId) {
    requireCondition(commands.includes(command), 'Unknown database command.');
    await db.query("set local search_path=pg_catalog,pg_temp; set local lock_timeout='10s'; set local statement_timeout='45s'");
    const { rows: [target] } = await db.query(`
        select current_user='postgres' and current_setting('server_version_num')::int>=150000 as supported,
            pg_try_advisory_xact_lock(190713,2) as locked,
            to_regnamespace('day_planner') is not null as occupied,
            to_regrole('day_planner_v2') is not null as has_role`);
    requireCondition(target.supported, 'Use the postgres owner on PostgreSQL 15 or later.');
    requireCondition(target.locked, 'Another database operation is running.');
    if (command === 'setup') {
        requireCondition(!target.occupied && !target.has_role, 'Planner schema or role already exists. Use status.');
        await db.query(sql('schema'));
    } else {
        requireCondition(target.occupied && target.has_role, 'Check the selected database and installation.');
    }
    const { rows: [info] } = await db.query(`
        select installation_id, schema_version, maintenance, signup_enabled from day_planner.deployment
        where singleton for update`);
    requireCondition(info?.schema_version === SCHEMA_VERSION, 'Unexpected planner schema.');
    if (command === 'status') return info;
    requireCondition(command === 'setup' || expectedId === info.installation_id, 'Wrong installation ID.');
    if (command !== 'maintenance') {
        const { rows: [audit] } = await db.query(`
            select not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit or rolreplication)
                and not exists (select from pg_auth_members where member=r.oid) as restricted, rolcanlogin,
                not exists (select from day_planner.users u left join day_planner.state s on u.id=s.user_id
                    where s.user_id is null) as accounts_ready,
                (select count(*)=6 from pg_class c where c.relnamespace='day_planner'::regnamespace and
                    c.relname in ('tasks','notes','books','chapters','subjects','state')
                    and c.relrowsecurity and c.relforcerowsecurity) as isolated
            from pg_roles r where rolname='day_planner_v2'`);
        requireCondition(audit?.restricted && audit.accounts_ready && audit.isolated &&
            Object.values(await verifyPrivileges(db)).every(Boolean), 'Unexpected planner privileges or account state.');
        if (controls.has(command)) requireCondition(audit.rolcanlogin, 'Runtime login is disabled.');
    }
    if (controls.has(command)) {
        const { rows: [result] } = await db.query(`
            update day_planner.deployment set maintenance=$1,signup_enabled=$2 where singleton
            returning installation_id,maintenance,signup_enabled`, controls.get(command));
        return result;
    }
    requireCondition(info.maintenance && !info.signup_enabled, 'Enter maintenance before rotating the database password.');
    await db.query(sql('rotate-login'));
    const { rows: [login] } = await db.query('select pg_temp.issue_planner_password() as password');
    requireCondition(/^[a-f0-9]{64}$/.test(login?.password), 'Runtime password generation failed.');
    return { ...info, password: login.password };
}

export async function execute(db, command, id) {
    await db.query('begin');
    try {
        const result = await operate(db, command, id);
        await db.query('commit');
        return result;
    } catch (error) {
        await db.query('rollback').catch(() => {});
        throw error;
    }
}

async function main() {
    const command = process.argv[2];
    if (!command || command === '--help') {
        console.log('npm run db -- setup | status | members | open | maintenance | rotate\nSee DEPLOYMENT.md for instructions.');
        return;
    }
    requireCondition(commands.includes(command) && process.argv.length === 3 && !process.env.VERCEL &&
        process.stdin.isTTY && process.stdout.isTTY, 'Run one command in a private local terminal.');
    const host = (await prompt('Shared pooler hostname only (or 127.0.0.1 for local development): ')).trim();
    const local = host === '127.0.0.1';
    const project = (await prompt(local ? 'Local port: ' : 'Project reference: ')).trim();
    const certificate = local ? '' : (await prompt('CA certificate file path (Enter for Node trusted roots): ')).trim();
    const ca = certificate ? readFileSync(certificate, 'utf8') : undefined;
    requireCondition(!certificate || ca.includes('-----BEGIN CERTIFICATE-----'), 'Expected a PEM certificate.');
    const id = ['setup','status'].includes(command) ? undefined : (await prompt('Installation ID: ')).trim();
    const options = ownerOptions(host, project, await prompt('Postgres database password (hidden): ', true), ca);
    const db = new Client(options);
    db.on('error', () => console.error('Connection interrupted. Check status before retrying.'));
    let result;
    try {
        await db.connect();
        result = await execute(db, command, id);
    } finally {
        await db.end();
    }
    console.log('Installation', result.installation_id, 'maintenance', result.maintenance, 'signup', result.signup_enabled);
    if (result.password) {
        console.log('Store these server settings privately.');
        console.log('PLANNER_DATABASE_URL=' + runtimeUrl(options, result.password));
        if (command === 'setup') {
            console.log('PLANNER_SESSION_SECRET=' + randomBytes(32).toString('hex'));
            console.log('PLANNER_MAINTENANCE=1\nPLANNER_SIGNUP_ENABLED=0');
        }
        if (ca) console.log('PLANNER_DATABASE_CA=' + ca.trim().replace(/\r?\n/g, '\\n'));
    }
}

if (import.meta.main) main().catch(error => {
    // Neither connection options nor server error text are safe to print.
    const reason = error instanceof SetupError ? error.message :
        /^[A-Z0-9_]{5,32}$/.test(error.code) ? error.code : 'Check connection settings and permissions.';
    console.error('Database operation stopped.', reason);
    process.exitCode = 1;
});
