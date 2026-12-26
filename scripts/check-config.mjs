import { validVerifier } from '../src/lib/password.mjs';
import { database, connectionOptions } from '../src/lib/supabase-server.js';

let failure = false;
function check(label, passed) {
    console.log(passed ? 'PASS' : 'FAIL', label);
    if (!passed) failure = true;
}

check('Login verifier', validVerifier(process.env.PLANNER_PASSWORD_HASH));
check('No public planner credentials', !Object.keys(process.env).some(name =>
    name.startsWith('NEXT_PUBLIC_PLANNER_') || name.startsWith('NEXT_PUBLIC_SUPABASE_')));
try {
    connectionOptions(process.env.PLANNER_DATABASE_URL);
    check('Restricted database URL', true);
} catch {
    check('Restricted database URL', false);
}
if (!failure && process.argv.includes('--online')) {
    const db = database();
    try {
        const { rows: [result] } = await db.query(`
            select current_user = 'day_planner_app' as app_role,
                has_table_privilege('day_planner.sessions', 'DELETE') as sessions,
                not has_schema_privilege(current_user, 'day_planner', 'CREATE') as limited,
                (select count(*) from day_planner.state) = 1 as sync_state,
                (select count(*) from pg_trigger t join pg_class c on t.tgrelid = c.oid
                    where c.relnamespace = 'day_planner'::regnamespace
                    and c.relname in ('tasks','notes','books','chapters') and t.tgenabled <> 'D'
                    and t.tgname in ('planner_revision', 'set_updated_at_' || c.relname)) = 8 as triggers,
                (select count(*) from day_planner.tasks) as tasks,
                (select count(*) from day_planner.chapters) as chapters,
                (select count(*) from day_planner.books) as books,
                (select count(*) from day_planner.notes) as notes`);
        for (const label of ['app_role','sessions','limited','sync_state','triggers']) check(label, result[label]);
        for (const table of ['tasks','chapters','books','notes']) console.log(table, result[table]);
    } catch (error) {
        check('Database connection and migrated schema', false);
        if (/^[A-Z_0-9]+$/.test(error.code)) console.error('Database error code', error.code);
    } finally {
        await db.end();
    }
}
if (failure) {
    console.error('See DEPLOYMENT.md. Keep credentials out of logs and chat.');
    process.exitCode = 1;
}
