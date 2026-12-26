import { editTask, normalizeTask } from './planner.mjs';

function replace(rows, id, record, index) {
    const at = rows.findIndex(row => row.id === id);
    if (at < 0 && !record) return rows;
    const next = rows.slice();
    if (at < 0) next.splice(index, 0, record);
    else if (!record) next.splice(at, 1);
    else next[at] = record;
    return next;
}

// One in-flight write per row. A newer local edit replaces only the queued snapshot.
export function createSync({ read, send, report }) {
    const pending = new Map();
    let loading, targets, version;
    const listeners = new Set();

    async function drain(entry) {
        let saved = true;
        while (true) {
            const { table, id, committed, desired } = entry;
            const method = !desired ? 'DELETE' : committed ? 'PATCH' : 'POST';
            const body = method === 'POST' ? desired : {
                ...(desired || { id }), updated_at: committed.updated_at,
            };
            try {
                const result = await send(table, method, body);
                entry.committed = result.data;
                if (result.conflict) {
                    saved = false;
                    report(table, result.conflict);
                    break;
                }
            } catch (error) {
                saved = false;
                report(table, error.message);
                break;
            }
            if (pending.get(entry.key) !== entry) return;
            if (entry.desired === desired) break;
        }
        if (pending.get(entry.key) !== entry) return;
        pending.delete(entry.key);
        entry.set(rows => replace(rows, entry.id, entry.committed, entry.index));
        return saved;
    }

    function change(table, set, id, action, value) {
        let before;
        let after;
        let index;
        // Jotai's primitive atom setter runs this updater synchronously, even between renders.
        set(rows => {
            index = rows.findIndex(row => row.id === id);
            before = rows[index];
            if (action === 'add') {
                if (before) return rows;
                index = table === 'notes' ? 0 : rows.length;
                after = value;
            } else if (!before) {
                return rows;
            } else if (action === 'update') {
                const patch = typeof value === 'function' ? value(before) : value;
                after = table === 'tasks' ? editTask(before, patch) : { ...before, ...patch };
                after.id = id;
            } else {
                after = null;
            }
            return replace(rows, id, after, index);
        });
        if (after === undefined) return;
        const key = table + '/' + id;
        loading?.changed.add(key);
        const entry = pending.get(key);
        if (entry) {
            entry.desired = after;
            return entry.promise;
        }
        const next = { key, table, set, id, index, committed: before, desired: after };
        pending.set(key, next);
        next.promise = drain(next);
        return next.promise;
    }

    async function snapshot(tables, job) {
        // Never publish a mix of old and new pages, even if another device
        // commits during a multi-page read. Retry a bounded number of times.
        for (let attempt = 0; attempt < 3; attempt++) {
            const revisions = new Set();
            const results = await Promise.all(tables.map(async table => {
                const rows = [];
                let cursor;
                do {
                    if (job !== loading) return;
                    const page = await read(table, cursor);
                    if (!Array.isArray(page.data) || typeof page.version !== 'string' ||
                        (page.next && (!page.data.length || page.next <= (cursor || '')))) {
                        throw new Error('Invalid page');
                    }
                    revisions.add(page.version);
                    rows.push(...page.data);
                    cursor = page.next;
                } while (cursor && revisions.size === 1);
                const direction = table === 'notes' ? -1 : 1;
                rows.sort((a, b) => direction * (Date.parse(a.created_at) - Date.parse(b.created_at)) ||
                    a.id.localeCompare(b.id));
                return [table, table === 'tasks' ? rows.map(normalizeTask) : rows];
            }));
            if (loading !== job) return;
            if (revisions.size === 1) return { results, revision: [...revisions][0] };
        }
        throw new Error('Planner changed during reload');
    }

    function load(setters) {
        // Share Strict Mode / reconnect reads. Protect writes even if they finish before GET.
        if (loading) return loading.promise;
        targets = setters;
        const changed = new Set(pending.keys());
        const job = { changed };
        loading = job;
        job.promise = snapshot(Object.keys(setters), job).then(result => {
            if (loading !== job) return;
            for (const [table, rows] of result.results) {
                const dirty = row => changed.has(table + '/' + row.id);
                setters[table](current => {
                    const kept = current.filter(dirty);
                    const fresh = rows.filter(row => !dirty(row));
                    return table === 'notes' ? [...kept, ...fresh] : [...fresh, ...kept];
                });
            }
            version = changed.size ? undefined : result.revision;
            for (const notify of listeners) notify('done');
        }).catch(() => {
            if (loading === job) {
                version = undefined;
                for (const notify of listeners) notify('error');
                throw new Error('Planner load failed');
            }
        }).finally(() => {
            if (loading === job) loading = null;
        });
        return job.promise;
    }

    function flush() {
        return Promise.all([...pending.values()].map(entry => entry.promise));
    }

    function reset() {
        loading = null;
        targets = version = undefined;
        pending.clear();
    }

    function disconnect() {
        loading = null;
        targets = version = undefined;
        // Stop publishing into the cleared store while pending operations finish on logout.
        for (const entry of pending.values()) entry.set = () => {};
        return flush();
    }

    function refresh(latest) {
        if (targets && latest !== version) return load(targets);
    }

    function onStatus(callback) {
        listeners.add(callback);
        return () => listeners.delete(callback);
    }

    return { change, load, flush, reset, disconnect, refresh, onStatus };
}
