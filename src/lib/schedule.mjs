// Calendar math uses local clock minutes, independent of DST or browser time zone.
export function minutes(time) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
    return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function duration(task) {
    const start = minutes(task.start_time);
    const end = minutes(task.end_time);
    return start === null || end === null ? 0 : (end - start + 1440) % 1440;
}

export function endTime(start, length) {
    const end = (minutes(start) + length) % 1440;
    return String(Math.floor(end / 60)).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0');
}

export function spanLabel(total) {
    const hours = Math.floor(total / 60);
    const remainder = total % 60;
    return [hours && hours + 'h', remainder && remainder + 'm'].filter(Boolean).join(' ') || '0h';
}

export function clockLabel(value) {
    const hour = Math.floor(value / 60) % 24;
    return (hour % 12 || 12) + ':' + String(value % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM');
}

export function rangeLabel(task) {
    const start = minutes(task.start_time);
    const end = minutes(task.end_time);
    if (start == null || end == null) return 'Unscheduled';
    const from = clockLabel(start);
    const to = clockLabel(end);
    return (from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from) + ' – ' + to;
}

// Split cross-midnight blocks without double-counting them in analytics.
export function daySegments(tasks, days, previousDate) {
    const columns = days.map(() => []);
    const indices = new Map(days.map((day, i) => [day.date, i]));
    indices.set(previousDate, -1);
    for (const task of tasks) {
        const index = indices.get(task.date);
        if (index === undefined) continue;
        const start = minutes(task.start_time);
        if (start === null) continue;
        const end = start + Math.max(duration(task), 1);
        if (index >= 0) columns[index].push({ task, start, end: Math.min(end, 1440) });
        if (end > 1440 && columns[index + 1]) {
            columns[index + 1].push({ task, start: 0, end: end - 1440 });
        }
    }
    return columns.map(layoutSegments);
}

function layoutSegments(segments) {
    segments.sort((a, b) => a.start - b.start || b.end - a.end);
    let group = [];
    let lanes = [];
    let until = 0;
    const finish = () => {
        for (const segment of group) segment.count = lanes.length;
        group = [];
        lanes = [];
    };
    for (const segment of segments) {
        if (segment.start >= until) finish();
        // Reserve a usable hit target even for a five-minute session.
        const end = Math.max(segment.end, segment.start + 22);
        const lane = lanes.findIndex(last => last <= segment.start);
        segment.lane = lane === -1 ? lanes.length : lane;
        lanes[segment.lane] = end;
        until = Math.max(until, end);
        group.push(segment);
    }
    finish();
    return segments;
}
