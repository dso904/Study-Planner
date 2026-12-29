import { Client } from 'pg';
import { verifyPrivileges } from './verify-privileges.mjs';
import { connectionOptions } from '../src/lib/supabase-server.js';
import { runtimeConfig, deploymentStatus } from '../src/lib/deployment.mjs';

function check(label, passed) {
    console.log(passed ? 'PASS' : 'FAIL', label);
    if (!passed) process.exitCode = 1;
}

async function inspect(options, config) {
    const db = new Client(options);
    try {
        await db.connect();
        await db.query('begin read only');
        const deployment = await deploymentStatus(db);
        check('Maintenance switches agree', config.maintenance === deployment.maintenance);
        check('Signup switches agree', config.signup === deployment.signup_enabled);
        for (const [label, passed] of Object.entries(await verifyPrivileges(db))) check(label,passed);
        const { rows: [result] } = await db.query(`
            select
                (select not (rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication or rolinherit)
                    and not exists (select from pg_auth_members where member=r.oid)
                    from pg_roles r where rolname=current_user) as restricted,
                not has_schema_privilege(current_user, 'day_planner', 'CREATE') as no_ddl,
                (select count(*) = 6 from pg_class c
                    where c.relnamespace='day_planner'::regnamespace
                    and c.relname in ('tasks','books','chapters','subjects','notes','state')
                    and c.relrowsecurity and c.relforcerowsecurity
                    and c.relowner <> current_user::regrole
                    and exists (select from pg_policy p where p.polrelid=c.oid
                        and p.polname='owned_rows' and not p.polpermissive
                        and p.polqual is not null and p.polwithcheck is not null
                        and current_user::regrole::oid = any(p.polroles))
                    and not has_table_privilege(current_user,c.oid,'TRUNCATE')) as ownership,
                not exists (select from unnest(array['users','sessions','recovery_codes','reset_grants',
                    'login_limits','unresolved_links','deployment']) t
                    where has_table_privilege(current_user,'day_planner.' || t,
                        'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) as account_privacy,
                not has_table_privilege(current_user,'day_planner.state','INSERT,UPDATE,DELETE') as revision_read_only,
                (select count(*) = 13 from pg_trigger t join pg_class c on t.tgrelid=c.oid
                    where c.relnamespace='day_planner'::regnamespace and t.tgenabled in ('O','A')
                    and c.relname in ('tasks','books','chapters','subjects','notes')
                    and t.tgname in ('planner_revision','set_updated_at','active_subject')) as triggers,
                day_planner.request_user() is null as no_ambient_session`);
        for (const [name, passed] of Object.entries(result)) check(name, passed);
        await db.query('rollback');
    } finally {
        await db.end();
    }
}

if (process.argv.includes('--help')) {
    console.log(`npm run config:check checks the private runtime environment and URL locally.
Add -- --online for read-only inspection of the configured database and deployment switches.
The npm command loads .env.local when present. Never use the migration owner shell.`);
    process.exit(0);
}

try {
    const config = runtimeConfig();
    check('Private runtime settings', true);
    const options = connectionOptions(process.env.PLANNER_DATABASE_URL);
    check('Restricted database URL', true);
    if (process.argv.includes('--online')) await inspect(options, config);
} catch (error) {
    if (/^[A-Z0-9_]{5,24}$/.test(error.code)) console.error('Inspection error code',error.code);
    check('Runtime configuration or database inspection', false);
}
if (process.exitCode) console.error('Check configuration privately. Never publish credentials or driver errors.');
