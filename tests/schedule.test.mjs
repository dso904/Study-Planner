import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutes, duration, daySegments, endTime, spanLabel, rangeLabel } from '../src/lib/schedule.mjs';

const days = [{ date: '2026-12-28' }, { date: '2026-12-29' }];
const previous = '2026-12-27';
const task = (start_time, end_time, date = days[0].date) => ({ start_time, end_time, date });

test('clock times validate and format consistently around noon and midnight', () => {
    for (const invalid of [null, '24:00', '09:60', '1234', '1:30']) assert.equal(minutes(invalid), null);
    assert.equal(rangeLabel(task('00:15', '01:00')), '12:15 – 1:00 AM');
    assert.equal(rangeLabel(task('11:45', '12:30')), '11:45 AM – 12:30 PM');
    assert.equal(spanLabel(duration(task('23:30', '01:15'))), '1h 45m');
    assert.equal(duration(task('09:00', '09:00')), 0);
    assert.equal(endTime('23:45', 90), '01:15');
    assert.equal(endTime('23:00', 60), '00:00');
});

test('an overnight session is clipped to each day, including the previous week', () => {
    const overnight = task('23:40', '00:45');
    const [mon, tue] = daySegments([task('21:00', '02:20', previous), overnight], days, previous);
    assert.deepEqual(mon.map(t => [t.start, t.end]), [[0, 140], [1420, 1440]]);
    assert.deepEqual(tue.map(t => [t.start, t.end]), [[0, 45]]);
    assert.equal(mon[1].task, tue[0].task);
    assert.equal(mon[1].end - mon[1].start + tue[0].end, duration(overnight));
    assert.equal(daySegments([task('23:00', '00:00')], days, previous)[1].length, 0);
});

test('overlaps share only their connected group and reuse a free lane', () => {
    const [column] = daySegments([
        task('11:00', '12:00'), task('09:30', '10:00'), task('09:00', '11:00'), task('10:00', '10:45'),
    ], days, previous);
    assert.deepEqual(column.map(t => [t.lane, t.count]), [[0, 2], [1, 2], [1, 2], [0, 1]]);
});

test('adjacent tiny sessions keep separate hit targets', () => {
    const [column] = daySegments([task('08:01', '08:06'), task('08:06', '08:12')], days, previous);
    assert.deepEqual(column.map(t => t.lane), [0, 1]);
});
