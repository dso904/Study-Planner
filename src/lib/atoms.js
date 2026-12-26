'use client';

import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { atomWithStorage } from 'jotai/utils';
import { useMemo, useCallback } from 'react';
import { plannerSync } from './api.js';
import { dayjs, inWeek } from './dates.js';
import { isBacklog } from './planner.mjs';
import { SUBJECTS } from './subjects.mjs';

export { SUBJECTS };
export const SUBJECT_COLOR_MAP = Object.fromEntries(SUBJECTS.map(s => [s.id, s.color]));

export function getSubjectColorById(id) {
    return Object.hasOwn(SUBJECT_COLOR_MAP, id) ? SUBJECT_COLOR_MAP[id] : '#8b5cf6';
}

export const tasksAtom = atom([]);
export const chaptersAtom = atom([]);
export const notesAtom = atom([]);
export const booksAtom = atom([]);
export const hydrationStatusAtom = atom('idle');
hydrationStatusAtom.onMount = set => plannerSync.onReady(() => set('done'));
export const sidebarCollapsedAtom = atomWithStorage('dp-sidebar-collapsed', false);
export const notesPanelOpenAtom = atom(false);
export const currentWeekStartAtom = atom(dayjs().startOf('isoWeek').format('YYYY-MM-DD'));

export const SCHEDULE = {
    slotDuration: 60,
    dayStartHour: 6,
    dayEndHour: 24,
    weekStartDay: 1,
};

function useActions(table, target) {
    const set = useSetAtom(target);
    return useMemo(() => ({
        add: record => plannerSync.change(table, set, record.id, 'add', record),
        update: (id, patch) => plannerSync.change(table, set, id, 'update', patch),
        remove: id => plannerSync.change(table, set, id, 'delete'),
    }), [table, set]);
}

export function useTaskActions() {
    const tasks = useAtomValue(tasksAtom);
    const { add, update, remove } = useActions('tasks', tasksAtom);
    const getTasksForDate = useCallback(date => {
        const key = dayjs(date).format('YYYY-MM-DD');
        return tasks.filter(t => t.date === key);
    }, [tasks]);
    const getTasksForWeek = useCallback(start => tasks.filter(t => inWeek(t.date, start)), [tasks]);
    const getBacklogs = useCallback(() => {
        const today = dayjs().format('YYYY-MM-DD');
        return tasks.filter(t => isBacklog(t, today));
    }, [tasks]);
    return { tasks, addTask: add, updateTask: update, deleteTask: remove, getTasksForDate, getTasksForWeek, getBacklogs };
}

export function useChapterActions() {
    const chapters = useAtomValue(chaptersAtom);
    const { add, update, remove } = useActions('chapters', chaptersAtom);
    const getChaptersBySubject = useCallback(id => chapters.filter(c => c.subject_id === id), [chapters]);
    return { chapters, addChapter: add, updateChapter: update, deleteChapter: remove, getChaptersBySubject };
}

export function useNoteActions() {
    const notes = useAtomValue(notesAtom);
    const { add, update, remove } = useActions('notes', notesAtom);
    const addNote = useCallback(text => add({ id: crypto.randomUUID(), text, done: false }), [add]);
    const toggleNote = useCallback(id => update(id, note => ({ done: !note.done })), [update]);
    const editNote = useCallback((id, text) => update(id, { text }), [update]);
    return { notes, addNote, toggleNote, deleteNote: remove, editNote };
}

export function useBookActions() {
    const books = useAtomValue(booksAtom);
    const { add, update, remove } = useActions('books', booksAtom);
    const getBooksBySubject = useCallback(id => books.filter(b => b.subject_id === id), [books]);
    return { books, addBook: add, updateBook: update, deleteBook: remove, getBooksBySubject };
}

export function useWeekNavigation() {
    const [currentWeekStart, setCurrentWeekStart] = useAtom(currentWeekStartAtom);
    const shift = days => setCurrentWeekStart(start => dayjs(start).add(days, 'day').format('YYYY-MM-DD'));
    return {
        currentWeekStart, setCurrentWeekStart,
        goToPreviousWeek: () => shift(-7),
        goToNextWeek: () => shift(7),
        goToThisWeek: () => setCurrentWeekStart(dayjs().startOf('isoWeek').format('YYYY-MM-DD')),
    };
}

export function loadFromServer(tasks, chapters, notes, books) {
    return plannerSync.load({ tasks, chapters, notes, books });
}
