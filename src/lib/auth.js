'use client';

import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { createPlannerSync } from './api.js';
import { idleSeconds, sessionHeader } from './session-policy.js';
import { prepareReload, setProof, takeReloadProof } from './tab-session.js';
import { clearWorkspaceAtom, createWorkspaceStore } from './view.js';

const paths = new Set(['/planner', '/dashboard', '/subjects', '/library', '/backlogs', '/settings']);
export const workspacePath = path => paths.has(path) ? path : '/planner';

const listeners = new Set();
const warningId = 'session-warning';
let snapshot = null; // null during initial verification, false when locked
let active;
let revision = 0;
let logout = Promise.resolve();
// Only used for the login screen's return message. Never persisted.
export let signedOutHere = false;
let channel;
let initialized = false;
let suspended = false;

function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function useSession() {
    return useSyncExternalStore(subscribe, () => snapshot, () => null);
}

export function isCurrentSession(id) {
    return !!active && active.id === id && active.expires > Date.now() && !suspended;
}

export function updateSessionAccount(id, changes) {
    if (!isCurrentSession(id)) return;
    publish({ ...snapshot, account: { ...snapshot.account, ...changes } });
}

function publish(value) {
    snapshot = value;
    for (const notify of listeners) notify();
}

async function sessionRequest(method, proof, body, path = '/api/session') {
    const response = await fetch(path, {
        method, cache: 'no-store', credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json' } : { [sessionHeader]: proof },
        signal: AbortSignal.timeout(12000), keepalive: method === 'DELETE',
        body: body && JSON.stringify(body),
    });
    if (response.status === 401) return false;
    if (response.status === 429) throw new Error('Too many attempts. Try again in a minute.');
    if (!response.ok) throw new Error('Sign-in is unavailable. Please try again.');
    const result = await response.json();
    if (!result.ok) throw new Error('Invalid session response');
    return result;
}

function clearTimers(ticket) {
    clearTimeout(ticket.warning);
    clearTimeout(ticket.timeout);
    toast.dismiss(warningId);
}

function release(ticket) {
    ticket.proof = '';
    ticket.sync.reset();
}

function lock(ticket, drain = false) {
    if (ticket !== active) return;
    ++revision;
    active = null;
    setProof('');
    clearTimers(ticket);
    toast.dismiss();
    publish(false);
    ticket.store.set(clearWorkspaceAtom);
    if (!drain) release(ticket);
}

export function destroySession() {
    const ticket = active;
    if (!ticket) return;
    signedOutHere = true;
    lock(ticket, true);
    channel?.postMessage('logout');
    // Only the retired queue retains the old proof. Login waits for revocation.
    logout = ticket.sync.disconnect().then(async results => {
        if (results.includes(false)) toast.error('Some changes could not be saved before logout.');
        await sessionRequest('DELETE', ticket.proof);
    }).catch(() => {
        toast.error('Signed out here. Could not confirm server logout. Clear site cookies on shared devices.');
    }).finally(() => release(ticket));
}

export function sessionRevoked(sessionId) {
    if (active && active.id === sessionId) {
        lock(active);
        channel?.postMessage('logout');
    }
}

function expire(ticket) {
    if (ticket !== active) return;
    lock(ticket);
    toast.info('Your session ended. Sign in again to continue.');
}

function timeout(ticket) {
    if (ticket !== active) return;
    logout = sessionRequest('DELETE', ticket.proof).catch(() => {});
    expire(ticket);
}

function schedule(ticket, result, startedAt, interaction = 0) {
    if (result.proof) {
        ticket.proof = result.proof;
        setProof(ticket.proof);
    }
    const deadline = Math.min(startedAt + result.remaining * 1000,
        interaction ? interaction + idleSeconds * 1000 : Infinity);
    if (!result.proof && ticket.expires && deadline >= ticket.expires - 1000) return;
    clearTimers(ticket);
    ticket.expires = deadline;
    ticket.renewable = result.renewable !== false;
    const delay = Math.max(0, deadline - Date.now());
    ticket.warning = setTimeout(() => {
        if (active !== ticket) return;
        toast.warning('Your session will end soon. Save your work.', {
            id: warningId, duration: Infinity,
            action: ticket.renewable ? {
                label: 'Stay signed in', onClick: () => {
                    if (ticket !== active) return;
                    ticket.activity = Date.now();
                    check(ticket);
                },
            } : undefined,
        });
    }, Math.max(0, delay - 60000));
    ticket.timeout = setTimeout(() => timeout(ticket), delay);
}

async function establish(proof, started, signal) {
    const now = Date.now();
    const result = await sessionRequest('GET', proof, undefined, '/api/db/snapshot');
    if (started !== revision || suspended || signal?.aborted || !result?.account ||
        !(now + result.remaining * 1000 > Date.now())) return false;
    const ticket = { id: started, proof, activity: 0, expire: () => expire(ticket) };
    ticket.sync = createPlannerSync(ticket);
    ticket.store = createWorkspaceStore(ticket.sync, result);
    active = ticket;
    signedOutHere = false;
    setProof(proof);
    schedule(ticket, result, now);
    publish({ id: ticket.id, store: ticket.store, account: result.account });
    return true;
}

export async function verifyCredentials(username, password, signal) {
    if (active) return false;
    const started = ++revision;
    await logout;
    if (started !== revision || suspended || signal?.aborted) return false;
    try {
        const result = await sessionRequest('POST', '', { username, password });
        if (!result?.proof || started !== revision || signal?.aborted) return false;
        channel?.postMessage('changed');
        return await establish(result.proof, started, signal);
    } catch (error) {
        if (error instanceof TypeError || error.name === 'TimeoutError') {
            throw new Error('Unable to reach your planner. Check your connection.');
        }
        throw error;
    }
}

async function check(ticket) {
    if (!ticket || active !== ticket || suspended) return;
    if (Date.now() >= ticket.expires) return timeout(ticket);
    if (ticket.checking) return;
    ticket.checking = true;
    const now = Date.now();
    const interaction = ticket.renewable && now - ticket.activity < 30000 ? ticket.activity : 0;
    ticket.activity = 0;
    try {
        const result = await sessionRequest(interaction ? 'PATCH' : 'GET', ticket.proof);
        if (ticket !== active || suspended) return;
        if (!result?.account || result.account.username !== snapshot.account.username) return expire(ticket);
        if (Date.now() >= ticket.expires) return timeout(ticket);
        schedule(ticket, result, now, interaction);
        if (result.account.displayName !== snapshot.account.displayName ||
            result.account.needsCodes !== snapshot.account.needsCodes) {
            publish({ ...snapshot, account: result.account });
        }
        ticket.sync.refresh(result.version)?.catch(() => {});
    } catch {
        if (active !== ticket) return;
        if (Date.now() >= ticket.expires) timeout(ticket);
        else ticket.activity = Math.max(ticket.activity, interaction);
    } finally {
        ticket.checking = false;
    }
}

export function monitorSession() {
    const recheck = () => {
        if (!document.hidden) check(active);
    };
    const interact = event => {
        if (!active || suspended || document.hidden || !event.isTrusted) return;
        if (Date.now() >= active.expires) return timeout(active);
        if (!active.renewable) return;
        active.activity = Date.now();
        if (active.expires - Date.now() < 60000) check(active);
    };
    const hide = event => {
        suspended = true;
        if (active?.expires > Date.now() && !event.persisted) prepareReload();
        document.body.hidden = true;
    };
    const show = event => {
        if (event.persisted) window.location.reload();
    };
    if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('planner-session');
        channel.onmessage = () => {
            if (active) expire(active);
            else if (snapshot === null) { ++revision; publish(false); }
        };
    }
    const events = {
        focus: recheck, popstate: recheck, online: recheck, pagehide: hide, pageshow: show,
        pointerdown: interact, keydown: interact, wheel: interact, touchmove: interact,
    };
    for (const [name, handler] of Object.entries(events)) window.addEventListener(name, handler);
    document.addEventListener('visibilitychange', recheck);
    const timer = setInterval(recheck, 15000);
    if (!initialized) {
        initialized = true;
        const proof = takeReloadProof();
        const started = ++revision;
        if (!proof) publish(false);
        else establish(proof, started).catch(() => false).then(ok => {
            if (!ok && started === revision) publish(false);
        });
    }
    return () => {
        channel?.close();
        channel = undefined;
        clearInterval(timer);
        for (const [name, handler] of Object.entries(events)) window.removeEventListener(name, handler);
        document.removeEventListener('visibilitychange', recheck);
    };
}
