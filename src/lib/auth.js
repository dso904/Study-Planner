'use client';

import { atom } from 'jotai';
import { toast } from 'sonner';
import { plannerSync } from './api.js';
import { tasksAtom, notesAtom, booksAtom, chaptersAtom, notesPanelOpenAtom, hydrationStatusAtom } from './atoms.js';

const endpoint = '/api/session';
const authenticated = atom(false);
let confirmed = false;
let revision = 0;
let logout = Promise.resolve();
let channel;
let expiresAt = 0;
const logoutKey = 'planner-logout-pending';

// A failed offline logout must not restore a still-valid cookie on reload.
// Only the retry marker persists. Credentials and planner data never go here.
function logoutPending() {
    try { return localStorage.getItem(logoutKey) === '1'; }
    catch { return false; }
}

function markLogout(pending) {
    try {
        if (pending) localStorage.setItem(logoutKey, '1');
        else localStorage.removeItem(logoutKey);
    } catch {
        // Private browsing can restrict storage. The server cookie still expires.
    }
}

export const isAuthenticatedAtom = atom(
    get => get(authenticated),
    (_get, set, value) => {
        set(authenticated, value);
        if (!value) {
            for (const target of [tasksAtom, notesAtom, booksAtom, chaptersAtom]) set(target, []);
            set(notesPanelOpenAtom, false);
            set(hydrationStatusAtom, 'idle');
        }
    },
);

async function sessionRequest(method, body) {
    const response = await fetch(endpoint, {
        method, cache: 'no-store', credentials: 'same-origin',
        signal: AbortSignal.timeout(12000),
        keepalive: method === 'DELETE',
        ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (response.status === 401) return false;
    if (response.status === 429) throw new Error('Too many attempts. Try again in a minute.');
    if (!response.ok) throw new Error('Sign-in is unavailable. Check the server configuration.');
    const result = await response.json();
    if (!result.ok) throw new Error('Invalid session response');
    return result;
}

export async function verifyCredentials(username, password) {
    revision++;
    await logout;
    try {
        const result = await sessionRequest('POST', { username, password });
        if (result) {
            markLogout(false);
            expiresAt = Date.now() + result.remaining * 1000;
        }
        return Boolean(result);
    } catch (error) {
        if (error instanceof TypeError || error.name === 'TimeoutError') {
            throw new Error('Unable to reach your planner. Check your connection.');
        }
        throw error;
    }
}

// Synchronous adapter for the existing gate. Only the server can issue a session.
export function createSession() {
    revision++;
    confirmed = true;
}

export function isSessionValid() {
    return confirmed;
}

export function destroySession() {
    revision++;
    confirmed = false;
    markLogout(true);
    channel?.postMessage('logout');
    logout = plannerSync.disconnect().then(async () => {
        plannerSync.reset();
        if (!await sessionRequest('DELETE')) throw new Error();
        markLogout(false);
    }).catch(() => {
        toast.error('Could not end the server session. Clear site cookies before leaving this device.');
    });
}

isAuthenticatedAtom.onMount = set => {
    let active = true;
    let checking = false;
    const expire = () => {
        revision++;
        confirmed = false;
        plannerSync.reset();
        set(false);
    };
    const check = async () => {
        if (checking || logoutPending()) return;
        checking = true;
        const started = revision;
        try {
            const result = await sessionRequest('GET');
            if (!active || started !== revision || logoutPending()) return;
            if (!result) expire();
            else {
                expiresAt = Date.now() + result.remaining * 1000;
                confirmed = true;
                set(true);
                // A form opened on an older record must keep its original version
                // until save, so a simultaneous edit on another device conflicts.
                if (!document.querySelector('[role="dialog"]') &&
                    !document.activeElement?.matches('input, textarea, [contenteditable=true]')) {
                    await plannerSync.refresh(result.version);
                }
            }
        } catch {
            if (active && started === revision && confirmed && Date.now() >= expiresAt) expire();
        } finally {
            checking = false;
        }
    };
    const recheck = () => { if (confirmed && !document.hidden) check(); };
    if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('planner-session');
        channel.onmessage = event => { if (event.data === 'logout') expire(); };
    }
    window.addEventListener('planner:expired', expire);
    window.addEventListener('focus', recheck);
    window.addEventListener('pageshow', recheck);
    document.addEventListener('visibilitychange', recheck);
    const timer = setInterval(recheck, 15000);
    check();
    return () => {
        active = false;
        channel?.close();
        channel = undefined;
        clearInterval(timer);
        window.removeEventListener('focus', recheck);
        window.removeEventListener('pageshow', recheck);
        window.removeEventListener('planner:expired', expire);
        document.removeEventListener('visibilitychange', recheck);
    };
};
