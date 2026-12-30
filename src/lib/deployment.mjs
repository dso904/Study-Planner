export const SCHEMA_VERSION = 3;
export const RUNTIME_ROLE = 'day_planner_v2';

// Return only fixed labels. Settings and connection strings must stay private.
export function configurationIssue(env = process.env) {
    if (!/^[a-f0-9]{64}$/.test(env.PLANNER_SESSION_SECRET ?? '')) return 'INVALID_SESSION_SECRET';
    if (!['0', '1'].includes(env.PLANNER_MAINTENANCE)) return 'INVALID_MAINTENANCE_FLAG';
    if (!['0', '1'].includes(env.PLANNER_SIGNUP_ENABLED)) return 'INVALID_SIGNUP_FLAG';
    if (env.PLANNER_MAINTENANCE === '1' && env.PLANNER_SIGNUP_ENABLED === '1') return 'CONFLICTING_FLAGS';
    if (Object.keys(env).some(key => key.startsWith('PLANNER_') && key !== 'PLANNER_DATABASE_URL' &&
        /^\s*postgres(?:ql)?:\/\//i.test(env[key]))) return 'OWNER_URL_IN_RUNTIME';
    if (Object.keys(env).some(name => name.startsWith('NEXT_PUBLIC_PLANNER_') ||
        name.startsWith('NEXT_PUBLIC_SUPABASE_'))) return 'PUBLIC_DATABASE_OR_PLANNER_VARIABLE';
    return null;
}

export function runtimeConfig(env = process.env) {
    if (configurationIssue(env)) throw new Error('Invalid server configuration');
    return {
        maintenance: env.PLANNER_MAINTENANCE === '1',
        signup: env.PLANNER_SIGNUP_ENABLED === '1',
    };
}

export async function deploymentStatus(client) {
    const { rows } = await client.query(`
        select current_user as role, d.* from day_planner.runtime_status() d`);
    const deployment = rows[0];
    if (rows.length !== 1 || deployment.role !== RUNTIME_ROLE ||
        deployment.schema_version !== SCHEMA_VERSION) {
        throw new Error('Incompatible planner database');
    }
    return deployment;
}

export async function requireAvailable(client, { signup = false } = {}) {
    const config = runtimeConfig();
    if (config.maintenance || (signup && !config.signup)) {
        throw new Error('Planner unavailable');
    }
    // The database gate holds the deployment row through commit, so a switch
    // to maintenance waits for all admitted operations to finish.
    const { rows: [status] } = await client.query(`
        select current_user as role, d.schema_version, day_planner.require_open($1)
        from day_planner.runtime_status() d`, [signup]);
    if (status?.role !== RUNTIME_ROLE || status.schema_version !== SCHEMA_VERSION) {
        throw new Error('Incompatible planner database');
    }
}
