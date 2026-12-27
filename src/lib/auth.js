'use client';

import { atom } from 'jotai';
import { toast } from 'sonner';
import { plannerSync } from './api.js';
import { idleSeconds, sessionHeader } from './session-policy.js';
import { getProof, prepareReload, setProof, takeReloadProof } from './tab-session.js';
import { tasksAtom, notesAtom, booksAtom, chaptersAtom, notesPanelOpenAtom, hydrationStatusAtom } from './atoms.js';

const authenticated = atom(null);
const warningId = 'session-warning';
let revision = 0;
let logout = Promise.resolve();
let channel;
let expiresAt = 0;
let activityAt = 0;
let renewable = false;
let warningTimer, expiryTimer;
let initialized = false;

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
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    else headers[sessionHeader] = getProof();
    const response = await fetch('/api/session', {
        method, headers, cache: 'no-store', credentials: 'same-origin',
        signal: AbortSignal.timeout(12000),
        keepalive: method === 'DELETE',
        body: body && JSON.stringify(body),
    });
    if (response.status === 401) return false;
    if (response.status === 429) throw new Error('Too many attempts. Try again in a minute.');
    if (!response.ok) throw new Error('Sign-in is unavailable. Please try again.');
    const result = await response.json();
    if (!result.ok) throw new Error('Invalid session response');
    return result;
}

function clearTimers() {
    clearTimeout(warningTimer);
    clearTimeout(expiryTimer);
    toast.dismiss(warningId);
}

function acceptSession(result, startedAt, interaction = 0) {
    if (result.proof) setProof(result.proof);
    const deadline = Math.min(startedAt + result.remaining * 1000,
        interaction ? interaction + idleSeconds * 1000 : Infinity);
    // Passive checks can shorten a deadline, never move it forward.
    if (!result.proof && expiresAt && deadline >= expiresAt - 1000) return;
    clearTimers();
    expiresAt = deadline;
    renewable = result.renewable !== false;
    const delay = Math.max(0, expiresAt - Date.now());
    warningTimer = setTimeout(() => {
        toast.warning('Your session will end soon. Save your work.', {
            id: warningId, duration: Infinity,
            action: renewable ? {
                label: 'Stay signed in', onClick: () => window.dispatchEvent(new Event('planner:continue')),
            } : undefined,
        });
    }, Math.max(0, delay - 60000));
    expiryTimer = setTimeout(() => window.dispatchEvent(new Event('planner:timeout')), delay);
}

export async function verifyCredentials(username, password) {
    const started = ++revision;
    await logout;
    try {
        const now = Date.now();
        const result = await sessionRequest('POST', { username, password });
        if (!result || started !== revision) return false;
        acceptSession(result, now);
        channel?.postMessage('changed');
        return true;
    } catch (error) {
        if (error instanceof TypeError || error.name === 'TimeoutError') {
            throw new Error('Unable to reach your planner. Check your connection.');
        }
        throw error;
    }
}

export function destroySession() {
    revision++;
    clearTimers();
    expiresAt = 0;
    activityAt = 0;
    channel?.postMessage('logout');
    // The shell locks immediately. Keep the proof only for draining existing
    // writes and revocation, never for a reload or a subsequent sign-in.
    logout = plannerSync.disconnect().then(async () => {
        plannerSync.reset();
        await sessionRequest('DELETE');
    }).catch(() => {
        toast.error('Signed out here. Could not confirm server logout. Clear site cookies on shared devices.');
    }).finally(() => setProof(''));
}

isAuthenticatedAtom.onMount = set => {
    let active = true;
    let checking = false;
    let suspended = false;
    if (!initialized) {
        initialized = true;
        setProof(takeReloadProof());
    }
    const expire = () => {
        if (expiresAt) toast.info('Your session ended. Sign in again to continue.');
        revision++;
        clearTimers();
        expiresAt = 0;
        activityAt = 0;
        setProof('');
        plannerSync.reset();
        set(false);
    };
    const timeout = () => {
        if (!expiresAt) return;
        // Capture the proof before clearing memory. The server also enforces
        // its deadline independently when this request cannot be delivered.
        logout = sessionRequest('DELETE').catch(() => {});
        expire();
    };
    const check = async () => {
        if (!getProof() || suspended) return;
        if (expiresAt && Date.now() >= expiresAt) return timeout();
        if (checking) return;
        checking = true;
        const started = revision;
        const now = Date.now();
        const interaction = renewable && now - activityAt < 30000 ? activityAt : 0;
        activityAt = 0;
        try {
            const result = await sessionRequest(interaction ? 'PATCH' : 'GET');
            if (!active || suspended || started !== revision) return;
            if (!result) return expire();
            acceptSession(result, now, interaction);
            set(true);
            plannerSync.refresh(result.version)?.catch(() => {});
        } catch {
            if (!active || started !== revision) return;
            if (!expiresAt) expire();
            else if (Date.now() >= expiresAt) timeout();
            else activityAt = Math.max(activityAt, interaction);
        } finally {
            checking = false;
        }
    };
    const recheck = () => {
        if (expiresAt && !document.hidden) check();
    };
    // Coalesce real interaction into the next sync. Neither focus nor the
    // sync interval by itself may keep an unattended planner unlocked.
    const interact = event => {
        if (!expiresAt || suspended || document.hidden || !event.isTrusted) return;
        if (Date.now() >= expiresAt) return timeout();
        if (!renewable) return;
        activityAt = Date.now();
        if (expiresAt - Date.now() < 60000) check();
    };
    const resume = () => {
        if (!expiresAt) return;
        activityAt = Date.now();
        recheck();
    };
    const hide = event => {
        suspended = true;
        // Only the incoming document can reliably identify a browser reload.
        if (expiresAt > Date.now() && !event.persisted) prepareReload();
        // Hide even the snapshot kept by the browser's back/forward cache.
        document.body.hidden = true;
    };
    const show = event => {
        if (!event.persisted) return;
        // Rebuild from the locked shell. Never paint a frozen planner or a
        // stale login form, even if logout happened while this page was away.
        if (expiresAt && Date.now() < expiresAt) prepareReload();
        window.location.reload();
    };
    if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('planner-session');
        channel.onmessage = () => { if (expiresAt) expire(); };
    }
    const listeners = {
        'planner:expired': expire, 'planner:continue': resume, 'planner:timeout': timeout,
        focus: recheck, popstate: recheck, online: recheck, pagehide: hide, pageshow: show,
        pointerdown: interact, keydown: interact, wheel: interact, touchmove: interact,
    };
    for (const [name, handler] of Object.entries(listeners)) window.addEventListener(name, handler);
    document.addEventListener('visibilitychange', recheck);
    const timer = setInterval(recheck, 15000);
    if (getProof()) check();
    else set(false);
    return () => {
        active = false;
        channel?.close();
        channel = undefined;
        clearInterval(timer);
        for (const [name, handler] of Object.entries(listeners)) window.removeEventListener(name, handler);
        document.removeEventListener('visibilitychange', recheck);
    };
};
