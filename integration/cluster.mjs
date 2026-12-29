import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from 'pg';
import { randomToken } from '../src/lib/auth-support.mjs';

export const host = '127.0.0.1';
export const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(path|systemroot|windir|home|userprofile|tmp|temp|appdata|localappdata|comspec|lang)$/i.test(key)));

export async function freePort() {
    const server = createServer().listen(0,host);
    await once(server,'listening');
    const { port } = server.address();
    await new Promise(resolve => server.close(resolve));
    return port;
}

export function run(command, args, vars = {}) {
    return execFileSync(command, args, { env: { ...env, ...vars }, windowsHide: true,
        encoding: 'utf8', timeout: 90000, stdio: command === 'pg_ctl' ? 'ignore' : ['ignore','pipe','pipe'] });
}

export async function connect(options) {
    const client = new Client(options);
    await client.connect();
    return client;
}

// Always provision a new cluster. No caller-supplied URL, existing data directory or .env credentials.
export async function cluster(work) {
    const root = mkdtempSync(join(tmpdir(), 'planner-suite-'));
    const data = join(root,'data');
    const pwfile = join(root,'init.txt');
    const port = await freePort();
    const password = randomToken();
    const options = { host, port, user:'postgres', database:'postgres', password };
    const url = 'postgresql://postgres:' + password + '@' + host + ':' + port + '/postgres';
    let db, started = false;
    try {
        writeFileSync(pwfile,password + '\n',{ mode:0o600 });
        run('initdb',['-U','postgres','-E','UTF8','--locale=C','--auth=scram-sha-256','--pwfile='+pwfile,'-D',data]);
        rmSync(pwfile);
        run('pg_ctl',['-D',data,'-l',join(root,'log'),'-o','-h '+host+' -p '+port+' -c unix_socket_directories=','-w','start']);
        started = true;
        db = await connect(options);
        await work({ db, root, url, options });
    } finally {
        await db?.end();
        if (started) run('pg_ctl',['-D',data,'-m','fast','-w','stop']);
        rmSync(root,{ recursive:true, force:true });
    }
}

export async function pooled({ root, options }, password, work) {
    const user = 'day_planner_v2';
    const port = await freePort();
    const ini = join(root,'pool.ini');
    writeFileSync(join(root,'users.txt'), '"' + user + '" "' + password + '"\n', { mode:0o600 });
    writeFileSync(ini,`[databases]
postgres = host=${host} port=${options.port} dbname=postgres
[pgbouncer]
listen_addr = ${host}
listen_port = ${port}
unix_socket_dir =
auth_type = scram-sha-256
auth_file = users.txt
pool_mode = transaction
default_pool_size = 1
max_client_conn = 40
`);
    const pool = spawn('pgbouncer',[ini], { cwd:root, env, windowsHide:true, stdio:['ignore','ignore','pipe'] });
    let failure;
    pool.on('error', e => { failure = e; });
    pool.stderr.on('data',chunk => {
        if (/FATAL|ERROR/.test(chunk)) console.error(String(chunk).replaceAll(password,'[redacted]'));
    });
    try {
        const runtime = { host,port,user,password,database:'postgres', connectionTimeoutMillis:3000 };
        for (let n=0; ; n++) {
            if (failure || pool.exitCode !== null) throw new Error('PgBouncer startup failed');
            try {
                const probe = await connect(runtime);
                await probe.end();
                break;
            } catch (e) {
                if (n >= 30) throw e;
                await sleep(100);
            }
        }
        await work(runtime,'postgresql://'+user+':'+password+'@'+host+':'+port+'/postgres');
    } finally {
        if (pool.pid && pool.exitCode === null) {
            const closed = once(pool,'exit');
            pool.kill();
            await closed;
        }
    }
}
