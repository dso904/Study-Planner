import { Pool } from 'pg';
import { requireAvailable, RUNTIME_ROLE } from './deployment.mjs';

// Only the server connects. Build the options explicitly so URL parameters cannot
// override TLS verification or switch to a different role.
export function connectionOptions(value) {
    const url = new URL(value);
    const local = ['127.0.0.1', 'localhost'].includes(url.hostname) && !process.env.VERCEL;
    const hosted = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
        url.port === '6543' && url.username.startsWith(RUNTIME_ROLE + '.') &&
        /^[a-z0-9]+$/.test(url.username.slice(RUNTIME_ROLE.length + 1));
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.pathname !== '/postgres' ||
        url.search || url.hash || !url.password || !(hosted || (local && url.username === RUNTIME_ROLE))) {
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

// Keep the driver error intact for transaction callers, but let the login
// handler identify the failed operation without logging the error object.
const failureStages = new WeakMap();
export const databaseFailureStage = error => failureStages.get(error);

function runtimePool() {
    if (pool) return pool;
    const options = connectionOptions(process.env.PLANNER_DATABASE_URL);
    pool = new Pool(options);
    pool.on('error', () => console.error('Planner database connection interrupted'));
    return pool;
}

// Never expose an unchecked pool. The transaction API keeps the same pg
// client through the deployment check, identity binding and protected work.
async function transaction(work, options) {
    let stage = 'database-url';
    let client;
    let discard = false;
    try {
        const pool = runtimePool();
        stage = 'database-connect';
        client = await pool.connect();
        stage = 'transaction-start';
        // One simple-query round trip, with all settings scoped to this transaction.
        await client.query(`begin;
            set local statement_timeout = '10s';
            set local lock_timeout = '5s';
            set local idle_in_transaction_session_timeout = '15s'`);
        stage = 'deployment-check';
        await requireAvailable(client, options);
        stage = 'query';
        const result = await work(client);
        stage = 'commit';
        await client.query('commit');
        return result;
    } catch (error) {
        if (error instanceof Error) failureStages.set(error, stage);
        if (!client) throw error;
        try {
            await client.query('rollback');
        } catch {
            discard = true;
        }
        throw error;
    } finally {
        client?.release(discard);
    }
}

const runtime = {
    transaction,
    query: (sql, values) => transaction(client => client.query(sql, values)),
};

export function database() {
    return runtime;
}
