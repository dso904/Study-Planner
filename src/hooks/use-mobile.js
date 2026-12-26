'use client';

import { useSyncExternalStore } from 'react';

const query = '(max-width: 768px)';
function subscribe(notify) {
    const media = window.matchMedia(query);
    media.addEventListener('change', notify);
    return () => media.removeEventListener('change', notify);
}

// Read the viewport before rendering the grid so phones skip the 168-cell week.
export function useIsMobile() {
    return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
