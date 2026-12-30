import assert from 'node:assert/strict';
import { cluster, pooled, run, connect } from './cluster.mjs';
import { roles } from '../tests/fixture.mjs';
import { execute, runtimeUrl } from '../scripts/database.mjs';
import { randomToken } from '../src/lib/auth-support.mjs';

const direct = process.argv.includes('--direct');

async function exercise(local) {
    const { db, root } = local;
    await assert.rejects(connect({...local.options,ssl:{rejectUnauthorized:true}}),/SSL/);
    await db.query(roles);
    const blocker = await connect(local.options);
    try {
        await blocker.query('begin; select pg_advisory_xact_lock(190713,2)');
        await assert.rejects(execute(db,'setup'), /operation is running/);
    } finally {
        await blocker.end();
    }
    const { installation_id: id, password: secret } = await execute(db,'setup');
    assert.ok(/^[a-f0-9]{64}$/.test(secret));
    const action = command => execute(db,command,id);
    await assert.rejects(action('setup'), /already exists/);
    const initial = await action('status');
    assert.ok(initial.maintenance && !initial.signup_enabled);
    assert.equal((await db.query('select count(*) from day_planner.users')).rows[0].count,'0');
    await assert.rejects(execute(db,'open','wrong'),/Wrong installation/);
    await db.query('grant select (password_hash) on day_planner.users to day_planner_v2');
    await assert.rejects(action('open'),/Unexpected planner privileges/);
    await db.query('revoke select (password_hash) on day_planner.users from day_planner_v2');
    await db.query('grant usage on schema day_planner to anon');
    await assert.rejects(action('open'),/Unexpected planner privileges/);
    await db.query('revoke usage on schema day_planner from anon');
    await action('members');
    await assert.rejects(action('rotate'),/maintenance/);
    await action('open');
    console.log('Installation, access controls and privileges passed');
    const verify = async (runtime,endpoint) => {
        const settings = { PLANNER_SESSION_SECRET:randomToken(), PLANNER_DATABASE_URL:endpoint,
            PLANNER_MAINTENANCE:'0', PLANNER_SIGNUP_ENABLED:'1' };
        const probe = await connect(runtime);
        try {
            assert.equal((await probe.query('select * from day_planner.runtime_status()')).rows[0].schema_version,3);
        } finally {
            await probe.end();
        }
        const config = () => run(process.execPath,['scripts/check-config.mjs','--online'],settings);
        assert.doesNotMatch(config(),/FAIL/);
        await action('maintenance');
        assert.throws(config);
        await assert.rejects(probeClosed(runtime),{code:'P0002'});
        await action('open');
        console.log(direct ? 'Direct connection only' : 'PgBouncer', 'restricted runtime checks passed');
        const { isolation } = await import('./isolation.mjs');
        await isolation(db,runtime,settings,direct);
        const { browserChecks } = await import('./browser.mjs');
        await browserChecks(db,settings,root);
    };
    if (direct) {
        await verify({ ...local.options,user:'day_planner_v2',password:secret },
            runtimeUrl(local.options, secret));
    } else await pooled(local,secret,verify);
}

async function probeClosed(runtime) {
    const db = await connect(runtime);
    try { await db.query('select day_planner.require_open(false)'); }
    finally { await db.end(); }
}

try {
    await cluster(exercise);
} catch (error) {
    if (error.stdout?.includes('FAIL')) console.error(error.stdout);
    // Never print driver diagnostics, connection strings, request headers or fixture credentials.
    console.error('Integration failure',error.code || error.name);
    console.error(error.stack.split('\n').filter(line=>line.trim().startsWith('at ')).slice(0,6).join('\n'));
    process.exitCode = 1;
}
