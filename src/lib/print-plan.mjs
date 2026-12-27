import { dayjs } from './dates.js';
import { duration } from './schedule.mjs';

// A task belongs to the day it starts. Overnight sessions keep their full
// duration, even on the last day of the selected week.
export function printPlan(tasks, date, weekly) {
    if (!date || !dayjs(date).isValid()) return null;
    const first = weekly ? dayjs(date).startOf('isoWeek') : dayjs(date);
    const days = Array.from({ length: weekly ? 7 : 1 }, (_, i) => ({
        date: first.add(i, 'day').format('YYYY-MM-DD'), tasks: [], minutes: 0,
    }));
    const byDate = new Map(days.map(day => [day.date, day]));
    let total = 0, minutes = 0, done = 0, high = 0;
    for (const task of tasks) {
        const day = byDate.get(task.date);
        if (!day) continue;
        day.tasks.push(task);
        day.minutes += duration(task);
        total++;
        if (task.status === 'done') done++;
        if (task.priority === 'high') high++;
    }
    for (const day of days) {
        day.tasks.sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
        minutes += day.minutes;
    }
    return { days, total, minutes, done, high };
}
