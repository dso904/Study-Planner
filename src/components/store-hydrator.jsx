'use client';

import { useEffect } from 'react';
import { useStore } from 'jotai';
import { collections, hydrationStatusAtom, snapshotAtom, syncAtom } from '@/lib/atoms';

export default function StoreHydrator() {
    const store = useStore();
    useEffect(() => {
        const sync = store.get(syncAtom);
        const unsubscribe = sync.onStatus(status => {
            if (status === 'error') store.set(hydrationStatusAtom, previous =>
                previous === 'idle' || previous === 'failed' ? 'failed' : 'error');
        });
        const load = () => {
            sync.load(collections, changes => store.set(snapshotAtom, changes)).catch(() => {});
        };
        load();
        window.addEventListener('online', load);
        return () => {
            window.removeEventListener('online', load);
            unsubscribe();
        };
    }, [store]);
    return null;
}
