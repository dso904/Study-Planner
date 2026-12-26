'use client';

import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { atomWithStorage } from 'jotai/utils';
import { useMemo, useCallback } from 'react';
import { plannerSync } from './api.js';
import { dayjs } from './dates.js';
export { SUBJECTS } from './subjects.mjs';

export const tasksAtom = atom([]);
export const chaptersAtom = atom([]);
export const notesAtom = atom([]);
export const booksAtom = atom([]);
export const hydrationStatusAtom = atom('idle');
hydrationStatusAtom.onMount = set => plannerSync.onStatus(set);
export const sidebarCollapsedAtom = atomWithStorage('dp-sidebar-collapsed', false);
export const notesPanelOpenAtom = atom(false);
export const currentWeekStartAtom = atom(dayjs().startOf('isoWeek').format('YYYY-MM-DD'));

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
    return { tasks, addTask: add, updateTask: update, deleteTask: remove };
}

export function useChapterActions() {
    const chapters = useAtomValue(chaptersAtom);
    const { add, update, remove } = useActions('chapters', chaptersAtom);
    return { chapters, addChapter: add, updateChapter: update, deleteChapter: remove };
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
    return { books, addBook: add, updateBook: update, deleteBook: remove };
}

export function useWeekNavigation() {
    const [currentWeekStart, setCurrentWeekStart] = useAtom(currentWeekStartAtom);
    const shift = days => setCurrentWeekStart(start => dayjs(start).add(days, 'day').format('YYYY-MM-DD'));
    return {
        currentWeekStart, setCurrentWeekStart,
        goToPreviousWeek: () => shift(-7),
        goToNextWeek: () => shift(7),
    };
}
