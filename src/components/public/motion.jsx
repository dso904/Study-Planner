'use client';

import { createContext, useContext, useState, useSyncExternalStore } from 'react';

const MotionContext = createContext(null);
const preference = '(prefers-reduced-motion: reduce)';
const storageKey = 'study-planner:motion';

function subscribe(notify) {
    const query = matchMedia(preference);
    query.addEventListener('change', notify);
    window.addEventListener('storage', notify);
    return () => {
        query.removeEventListener('change', notify);
        window.removeEventListener('storage', notify);
    };
}

function defaultMotion() {
    if (matchMedia(preference).matches) return 'off';
    try {
        if (localStorage.getItem(storageKey) === 'off') return 'off';
    } catch { /* Storage is optional. */ }
    return 'on';
}

export function Motion({ children }) {
    const initial = useSyncExternalStore(subscribe, defaultMotion, () => 'auto');
    const [choice, setChoice] = useState(null);
    const motion = choice ?? initial;
    function toggle() {
        const next = motion === 'off' ? 'on' : 'off';
        setChoice(next);
        try {
            // Always respect a device's reduced-motion setting on a fresh visit.
            if (next === 'off') localStorage.setItem(storageKey, next);
            else localStorage.removeItem(storageKey);
        } catch { /* Keep the in-memory choice when storage is blocked. */ }
    }
    return <MotionContext.Provider value={{ stopped: motion === 'off', toggle }}>
        <div className="dp-motion" data-motion={motion}>{children}</div>
    </MotionContext.Provider>;
}

export function MotionButton() {
    const { stopped, toggle } = useContext(MotionContext);
    return <button type="button" role="switch" className="dp-motion-switch" aria-checked={!stopped}
        onClick={toggle} title={stopped ? 'Enable site animations' : 'Disable site animations'}>
        Motion <span aria-hidden="true"/>
    </button>;
}

export function usePaused() {
    return useContext(MotionContext).stopped;
}
