'use client';

import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { useMemo, useCallback } from 'react';
import { dayjs } from './dates.js';
import { indexSubjects } from './subjects.mjs';

export const syncAtom = atom(null);
export const subjectsAtom = atom([]);
const subjectIndexAtom = atom(get => indexSubjects(get(subjectsAtom)));

export function useSubjects() {
    return useAtomValue(subjectIndexAtom);
}

export function useSubjectActions() {
    const { add, update, remove } = useActions('subjects', subjectsAtom);
    const sync = useAtomValue(syncAtom);
    return { add, update, remove, reorder: sync.reorder };
}
export const tasksAtom = atom([]);
export const chaptersAtom = atom([]);
export const notesAtom = atom([]);
export const booksAtom = atom([]);
export const hydrationStatusAtom = atom('idle');
export const notesPanelOpenAtom = atom(false);
export const currentWeekStartAtom = atom(dayjs().startOf('isoWeek').format('YYYY-MM-DD'));

function useActions(table, target) {
    const plannerSync = useAtomValue(syncAtom);
    const set = useSetAtom(target);
    return useMemo(() => ({
        add: record => plannerSync.change(table, set, record.id, 'add', record),
        update: (id, patch) => plannerSync.change(table, set, id, 'update', patch),
        remove: id => plannerSync.change(table, set, id, 'delete'),
    }), [table, set, plannerSync]);
}

export const collections = Object.freeze({
    subjects: subjectsAtom, tasks: tasksAtom, notes: notesAtom, chapters: chaptersAtom, books: booksAtom,
});

// A page never observes new tasks alongside an older subject or book map.
export const snapshotAtom = atom(null, (_get, set, changes) => {
    for (const [name, apply] of changes) set(collections[name], apply);
    set(hydrationStatusAtom, 'done');
});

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
