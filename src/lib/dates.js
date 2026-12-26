import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek.js';
import { clockLabel, endTime } from './schedule.mjs';

dayjs.extend(isoWeek);

export function getWeekDays(weekStartDate, today = dayjs()) {
    const start = dayjs(weekStartDate);
    return Array.from({ length: 7 }, (_, i) => {
        const date = start.add(i, 'day');
        return {
            date: date.format('YYYY-MM-DD'),
            dayName: date.format('ddd'),
            dayNumber: date.format('D'),
            isToday: date.isSame(today, 'day'),
        };
    });
}

export function getTimeSlots() {
    return Array.from({ length: 24 }, (_, hour) => ({
        label: clockLabel(hour * 60).replace(':00', ''),
        time: endTime('00:00', hour * 60),
    }));
}

export function getWeekRangeLabel(weekStartDate) {
    const start = dayjs(weekStartDate);
    const end = start.add(6, 'day');
    return start.format('MMM D') + ' – ' + end.format(start.month() === end.month() ? 'D, YYYY' : 'MMM D, YYYY');
}

export function inWeek(date, weekStartDate) {
    const start = dayjs(weekStartDate).startOf('day');
    const value = dayjs(date);
    return value >= start && value < start.add(7, 'day');
}

export { dayjs };
