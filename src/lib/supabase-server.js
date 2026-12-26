import { Pool } from 'pg';

// Only the server connects. Build the options explicitly so URL parameters cannot
// override TLS verification or switch to a different role.
export function connectionOptions(value) {
    const url = new URL(value);
    const local = ['127.0.0.1', 'localhost'].includes(url.hostname) && !process.env.VERCEL;
    const hosted = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
        url.port === '6543' && /^day_planner_app\.[a-z0-9]+$/.test(url.username);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.pathname !== '/postgres' ||
        url.search || url.hash || !url.password || !(hosted || (local && url.username === 'day_planner_app'))) {
        throw new Error('Expected the planner role and transaction pooler URL');
    }
    return {
        user: url.username, password: decodeURIComponent(url.password),
        host: url.hostname, database: 'postgres', port: Number(url.port || 5432),
        ssl: local ? false : {
            rejectUnauthorized: true,
            ca: process.env.PLANNER_DATABASE_CA?.replaceAll('\\n', '\n') || undefined,
        },
        max: 2, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000,
        query_timeout: 12000, allowExitOnIdle: true,
    };
}

let pool;

export function database() {
    if (pool) return pool;
    const options = connectionOptions(process.env.PLANNER_DATABASE_URL);
    pool = new Pool(options);
    pool.on('error', () => console.error('Planner database connection interrupted'));
    return pool;
}
