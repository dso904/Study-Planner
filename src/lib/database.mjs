import { json, readJson } from './http.mjs';
import { columns, parseRecord, validId, subjectMove } from './records.mjs';
import { sessionPrecheck, sessionResponse, withSession } from './api-auth.js';
import { unauthorized } from './auth-support.mjs';

const PAGE_SIZE = 48;
const BATCH_SIZE = 512;
const MAX_PAGE_BYTES = 4000000;
const tables = Object.keys(columns);
const methods = new Set(['GET','POST','PATCH','DELETE']);

function storageError(error) {
    if (error.code === '23503') return json({ error: 'Check subject, chapter and book links' }, 422);
    if (error.code === '23505') return json({ error: 'This name is already in use' }, 422);
    if (['23514','23502','22007','22008','22003','22P02'].includes(error.code)) {
        return json({ error: 'Invalid planner record' }, 400);
    }
    return json({ error: 'Planner storage unavailable' }, 503);
}

// Only tables in the fixed column map reach this query. PostgreSQL JSON
// preserves date strings and sub-millisecond timestamps through the driver.
function pageSql(table, after, size, bytes) {
    // Bound both the indexed scan and the JSON sent across the pool. The extra
    // row detects continuation. Two bytes per row cover commas and brackets.
    return `(select json_build_object(
            'data', coalesce(json_agg(item order by id) filter (where fits), '[]'::json),
            'more', bool_or(not fits))
        from (
            select id, item, row_number() over w <= ${size}
                and sum(octet_length(item::text) + 2) over w <= ${bytes} as fits
            from (
                select p.id, row_to_json(p) as item from (
                    select ${columns[table]} from day_planner.${table}
                    where user_id=$1 ${after ? 'and id > $2' : ''}
                    order by id limit ${size + 1}
                ) p
            ) records window w as (order by id rows unbounded preceding)
        ) sized)`;
}

function pageResult({ data, more }) {
    if (more && !data.length) return null;
    return { data, next: more ? data.at(-1).id : null };
}

const tooLarge = () => json({ error: 'An existing record exceeds the response limit' }, 422);

async function list(client, owner, table, cursor, batch) {
    const { rows: [row] } = await client.query(`
        select revision::text as version,
            ${pageSql(table, !!cursor, batch ? BATCH_SIZE : PAGE_SIZE, MAX_PAGE_BYTES)} as page
        from day_planner.state where user_id=$1`, cursor ? [owner, cursor] : [owner]);
    if (!row) return unauthorized();
    const page = pageResult(row.page);
    return page ? json({ ...page, version: row.version }) : tooLarge();
}

async function write(client, owner, table, method, record) {
    const target = 'day_planner.' + table;
    // Only the schema can supply a column name. Ownership comes from the
    // verified session, and timestamps are managed by defaults and triggers.
    const fields = columns[table].split(',').filter(key =>
        !['id','created_at','updated_at'].includes(key) && Object.hasOwn(record, key));
    const values = [owner, record.id];
    const condition = ' where user_id=$1 and id=$2 and updated_at is not distinct from $3::timestamptz';
    let sql;
    if (method === 'POST') {
        const params = fields.map(key => '$' + values.push(record[key]));
        sql = `insert into ${target} (user_id,id,${fields.join(',')})
            values ($1,$2,${params.join(',')}) on conflict (user_id,id) do nothing`;
    } else {
        values.push(record.updated_at);
        if (method === 'PATCH') {
            const changes = fields.map(key => key + '=$' + values.push(record[key]));
            sql = `update ${target} set ${changes.join(',')}` + condition;
        } else {
            sql = 'delete from ' + target + condition;
        }
    }

    const { rows } = await client.query(`with saved as (${sql} returning ${columns[table]})
        select to_jsonb(saved) as data from saved`, values);
    if (rows.length) return json({ ok: true, data: method === 'DELETE' ? null : rows[0].data });

    // Missing, deleted and foreign IDs all have the same response. A genuine
    // conflict may return only the requesting account's current public fields.
    const { rows: [current] } = await client.query(`select to_jsonb(p) as data from
        (select ${columns[table]} from ${target} where user_id=$1 and id=$2) p`, [owner, record.id]);
    return json({ error: 'Record changed. Check the latest version and try again.',
        data: current?.data ?? null }, 409);
}

function withPlanner(request, connect, work) {
    return withSession(request, async (client, auth) => {
        const { rows: [session] } = await client.query('select day_planner.lock_planner_session() as live');
        if (!session?.live || auth.until <= Date.now()) return unauthorized();
        return work(client, auth.userId, auth);
    }, connect, storageError);
}

const snapshotSql = `select revision::text as version, d.*,
    ${tables.map(table => pageSql(table, false, BATCH_SIZE, MAX_PAGE_BYTES / tables.length) + ' as ' + table).join(', ')}
    from day_planner.state cross join day_planner.session_details() d where user_id=$1`;

// Confirm the cookie and proof before returning any private data. One SELECT
// gives the session, revision and five first pages the same database snapshot.
export function plannerSnapshot(request, connect) {
    return withPlanner(request, connect, async (client, owner, auth) => {
        const started = Date.now();
        const { rows: [row] } = await client.query(snapshotSql, [owner]);
        if (!row) return unauthorized();
        const pages = {};
        for (const table of tables) {
            pages[table] = pageResult(row[table]);
            if (!pages[table]) return tooLarge();
        }
        return sessionResponse(row, auth, started, false, pages);
    });
}

export async function reorderSubjects(request, connect) {
    const denied = sessionPrecheck(request);
    if (denied) return denied;
    const { body, error } = await readJson(request, 1024);
    if (error) return error;
    const parsed = subjectMove.safeParse(body);
    if (!parsed.success || new URL(request.url).search) return json({ error: 'Invalid subject move' }, 400);
    const { item, neighbor, direction } = parsed.data;
    return withPlanner(request, connect, async (client, owner) => {
        // Lock in UUID order. Rank independently of gaps and tied sort keys
        // from concurrent additions. Validate both versions and adjacency.
        const { rows: [result] } = await client.query(`
            with locked as materialized (
                select id,sort_order,updated_at from day_planner.subjects
                where user_id=$1 and archived_at is null order by id for update
            ), ranked as (
                select *, (row_number() over(order by sort_order,id)-1)::integer as pos from locked
            ), pair as (
                select a.pos as first_pos, b.pos as second_pos from ranked a join ranked b
                on b.pos=a.pos+$6::integer where a.id=$2 and a.updated_at=$3 and b.id=$4 and b.updated_at=$5
            ), desired as (
                select r.id, case when r.id=$2 then second_pos when r.id=$4 then first_pos
                    else r.pos end as pos from ranked r cross join pair
            ), moved as (
                update day_planner.subjects s set sort_order=d.pos from desired d
                where s.user_id=$1 and s.id=d.id and s.sort_order<>d.pos returning s.id
            ) select exists(select from moved) as changed`,
        [owner,item.id,item.updated_at,neighbor.id,neighbor.updated_at,direction]);
        return result.changed ? json({ ok: true }) : json({ error: 'Subjects changed. Try again.' }, 409);
    });
}

export async function handleDatabase(request, table, connect) {
    const denied = sessionPrecheck(request);
    if (denied) return denied;
    if (!Object.hasOwn(columns, table)) return json({ error: 'Invalid table' }, 404);
    const method = request.method;
    if (!methods.has(method)) return json({ error: 'Invalid method' }, 405);
    const params = new URL(request.url).searchParams;
    const cursor = params.get('after');
    const batch = params.get('batch') === '1';
    if (params.size && (method !== 'GET' || params.size !== (batch ? 2 : 1) || !validId(cursor))) {
        return json({ error: 'Invalid page cursor' }, 400);
    }

    let record;
    if (method !== 'GET') {
        const { body, error } = await readJson(request);
        if (error) return error;
        record = parseRecord(table, method, body);
        if (!record) return json({ error: 'Invalid planner record' }, 400);
    }
    return withPlanner(request, connect, (client, owner) => method === 'GET'
        ? list(client, owner, table, cursor, batch)
        : write(client, owner, table, method, record));
}
