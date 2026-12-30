'use client';

import { atom, createStore } from 'jotai';
import { dayjs } from './dates.js';
import { tasksAtom, collections, currentWeekStartAtom, hydrationStatusAtom, notesPanelOpenAtom, snapshotAtom, syncAtom } from './atoms.js';
import { isBacklog } from './planner.mjs';
import { duration } from './schedule.mjs';

export const todayAtom = atom(dayjs().format('YYYY-MM-DD'));
todayAtom.onMount = set => {
    const refresh = () => set(dayjs().format('YYYY-MM-DD'));
    refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', refresh);
    };
};

export const editorAtom = atom(null);
export const plannerDayAtom = atom(null);

export function createWorkspaceStore(sync, initial) {
    const store = createStore();
    store.set(syncAtom, sync);
    store.set(currentWeekStartAtom, dayjs().startOf('isoWeek').format('YYYY-MM-DD'));
    store.set(todayAtom, dayjs().format('YYYY-MM-DD'));
    // Start any continuation pages while the route is opening. The session
    // owns this subscription and clears it on disconnect or reset.
    sync.onStatus(status => {
        if (status === 'error') store.set(hydrationStatusAtom, previous =>
            previous === 'idle' || previous === 'failed' ? 'failed' : 'error');
    });
    sync.load(collections, changes => store.set(snapshotAtom, changes), initial).catch(() => {});
    return store;
}

export const clearWorkspaceAtom = atom(null, (_get, set) => {
    for (const target of Object.values(collections)) set(target, []);
    set(notesPanelOpenAtom, false);
    set(editorAtom, null);
    set(plannerDayAtom, null);
    set(hydrationStatusAtom, 'idle');
});
export const backlogAtom = atom(get => {
    const today = get(todayAtom);
    return get(tasksAtom).filter(t => isBacklog(t, today)).sort((a, b) => b.date.localeCompare(a.date));
});
export const dailyAtom = atom(get => {
    const today = get(todayAtom);
    const dates = new Set();
    let total = 0, done = 0, time = 0;
    for (const t of get(tasksAtom)) {
        if (t.status === 'done') dates.add(t.date);
        if (t.date !== today) continue;
        total++;
        if (t.status === 'done') {
            done++;
            time += duration(t);
        }
    }
    let streak = 0;
    let date = dayjs(today).subtract(dates.has(today) ? 0 : 1, 'day');
    while (dates.has(date.format('YYYY-MM-DD'))) {
        streak++;
        date = date.subtract(1, 'day');
    }
    return { total, done, time, dates, streak };
});
