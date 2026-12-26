export function normalizeTask(task) {
    if (task.is_backlog && (task.status === 'done' || task.status === 'skipped')) {
        return { ...task, is_backlog: false };
    }
    return task;
}

export function editTask(current, changes) {
    const next = { ...current, ...changes };
    const dateOnly = Object.hasOwn(changes, 'date') && Object.keys(changes).length === 1;
    if (next.date !== current.date || (dateOnly && current.is_backlog)) {
        if (next.date !== current.date) next.original_date = current.original_date || current.date;
        next.is_backlog = false;
        if (next.status === 'missed') next.status = 'pending';
    }
    return normalizeTask(next);
}

export function isBacklog(task, today) {
    return task.status !== 'done' && task.status !== 'skipped' &&
        (task.is_backlog || task.date < today);
}
