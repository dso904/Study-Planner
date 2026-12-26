import { json, readJson } from './http.mjs';
import { columns, parseRecord, validId } from './records.mjs';

const unavailable = () => json({ error: 'Planner storage unavailable' }, 503);
const PAGE_SIZE = 48;

async function list(request, db, table) {
    const params = new URL(request.url).searchParams;
    const cursor = params.get('after');
    if ([...params.keys()].some(key => key !== 'after') || params.getAll('after').length > 1 ||
        (cursor !== null && !validId(cursor))) {
        return json({ error: 'Invalid page cursor' }, 400);
    }

    // Read the page and the database revision in the same PostgreSQL snapshot.
    // PostgreSQL JSON preserves calendar dates and microsecond timestamps.
    const { rows: [page] } = await db.query(`
        select revision::text as version,
            (select coalesce(json_agg(p order by p.id), '[]'::json)
                from (select ${columns[table]} from day_planner.${table}
                    where ($1::uuid is null or id > $1)
                    order by id limit $2) p) as data
        from day_planner.state where singleton`, [cursor, PAGE_SIZE + 1]);
    let more = page.data.length > PAGE_SIZE;
    page.data = page.data.slice(0, PAGE_SIZE);
    // Legacy records can exceed the new write limit. Keep below Vercel's response cap.
    while (Buffer.byteLength(JSON.stringify(page.data)) > 4000000) {
        if (page.data.length === 1) return json({ error: 'An existing record exceeds the response limit' }, 422);
        page.data.length = Math.ceil(page.data.length / 2);
        more = true;
    }
    return json({ ...page, next: more ? page.data.at(-1).id : null });
}

async function write(request, db, table) {
    const { body, error } = await readJson(request);
    if (error) return error;
    const record = parseRecord(table, request.method, body);
    if (!record) return json({ error: 'Invalid planner record' }, 400);

    // All identifiers come from fixed schemas. All values go through parameters.
    const { id, updated_at, created_at: _created, ...fields } = record;
    const keys = Object.keys(fields);
    const target = 'day_planner.' + table;
    const returning = ` returning ${columns[table]}`;
    const condition = ' where id = $1 and updated_at is not distinct from $2::timestamptz';
    let sql, values;
    if (request.method === 'POST') {
        const placeholders = keys.map((_, i) => '$' + (i + 2));
        sql = `insert into ${target} (id, ${keys.join(',')}) values ($1, ${placeholders.join(',')})
            on conflict (id) do nothing`;
        values = [id, ...Object.values(fields)];
    } else if (request.method === 'PATCH') {
        const assignments = keys.map((k, i) => k + ' = $' + (i + 3));
        sql = `update ${target} set ${assignments.join(',')}` + condition;
        values = [id, updated_at, ...Object.values(fields)];
    } else {
        sql = `delete from ${target}` + condition;
        values = [id, updated_at];
    }
    const result = await db.query(`with saved as (${sql + returning}) select to_jsonb(saved) as data from saved`, values);
    if (!result.rows.length) {
        const current = await db.query(`select to_jsonb(p) as data from
            (select ${columns[table]} from ${target} where id = $1) p`, [id]);
        return json({ error: 'Record changed. Check the latest version and try again.', data: current.rows[0]?.data ?? null }, 409);
    }
    return json({ ok: true, data: request.method === 'DELETE' ? null : result.rows[0].data });
}

export async function handleDatabase(request, table, db) {
    if (!Object.hasOwn(columns, table)) return json({ error: 'Invalid table' }, 404);
    if (!['GET','POST','PATCH','DELETE'].includes(request.method)) return json({ error: 'Invalid method' }, 405);
    try {
        return request.method === 'GET' ? await list(request, db, table) : await write(request, db, table);
    } catch (error) {
        if (error.code === '23503') return json({ error: 'Check the chapter, book and subject links' }, 422);
        return unavailable();
    }
}
