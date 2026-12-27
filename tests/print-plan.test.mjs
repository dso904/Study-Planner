import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printPlan } from '../src/lib/print-plan.mjs';

const task = (date, start_time, end_time, status = 'pending', priority = 'medium') =>
    ({ date, start_time, end_time, status, priority });

test('daily print keeps overlapping tasks, sorts by start and leaves source data untouched', () => {
    const tasks = [
        task('2027-01-01', '10:00', '11:00', 'done'),
        task('2027-01-01', '09:30', '10:30', 'pending', 'high'),
        task('2026-12-31', '23:45', '00:15'),
    ];
    const plan = printPlan(tasks, '2027-01-01', false);
    assert.equal(plan.days.length, 1);
    assert.deepEqual(plan.days[0].tasks.map(t => t.start_time), ['09:30', '10:00']);
    assert.equal(tasks[0].start_time, '10:00');
    assert.equal(plan.minutes, 120);
    assert.equal(plan.total, 2);
    assert.equal(plan.high, 1);
    assert.equal(plan.done, 1);
});

test('weekly print spans Monday through Sunday over New Year and counts an overnight task once', () => {
    const tasks = [
        task('2026-12-27', '23:30', '00:30'),
        task('2026-12-28', '09:00', '09:45'),
        task('2027-01-03', '23:00', '01:00'),
        task('2027-01-04', '09:00', '10:00'),
    ];
    const plan = printPlan(tasks, '2027-01-03', true);
    assert.equal(plan.days[0].date, '2026-12-28');
    assert.equal(plan.days[6].date, '2027-01-03');
    assert.deepEqual(plan.days.map(day => day.minutes), [45, 0, 0, 0, 0, 0, 120]);
    assert.equal(plan.minutes, 165);
    assert.equal(plan.total, 2);
});

test('clearing the date produces no sheet and an empty week has zero totals', () => {
    assert.equal(printPlan([], '', false), null);
    const plan = printPlan([], '2027-01-01', true);
    assert.equal(plan.total, 0);
    assert.equal(plan.minutes, 0);
});
