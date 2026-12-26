'use client';

import { useEffect } from 'react';
import { useSetAtom } from 'jotai';
import { tasksAtom, chaptersAtom, notesAtom, booksAtom } from '@/lib/atoms';
import { plannerSync } from '@/lib/api';

export default function StoreHydrator() {
    const setTasks = useSetAtom(tasksAtom);
    const setChapters = useSetAtom(chaptersAtom);
    const setNotes = useSetAtom(notesAtom);
    const setBooks = useSetAtom(booksAtom);

    useEffect(() => {
        const doLoad = () => {
            // Hydration status comes from the active sync job, including background refreshes.
            plannerSync.load({ tasks: setTasks, chapters: setChapters, notes: setNotes, books: setBooks })
                .catch(() => {});
        };

        // Initial load
        doLoad();

        // Re-sync when coming back online after a connection drop
        window.addEventListener('online', doLoad);
        return () => window.removeEventListener('online', doLoad);
    }, [setTasks, setChapters, setNotes, setBooks]);

    return null;
}
