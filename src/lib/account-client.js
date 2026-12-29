'use client';

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isCurrentSession, sessionRevoked } from './auth';
import { getProof } from './tab-session';
import { sessionHeader } from './session-policy';

// Pass a grant or a recovery batch between two client routes in this document.
// No serialization into the router, history, URL or browser storage.
let transfer = null;
let expiry;
const subscribers = new Set();

function subscribe(listener) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
}

export function clearTransfer() {
    clearTimeout(expiry);
    if (!transfer) return;
    transfer = null;
    for (const notify of subscribers) notify();
}

export function stageTransfer(path, data) {
    clearTimeout(expiry);
    transfer = { ...data, path, from: window.location.pathname };
    expiry = setTimeout(clearTransfer, 10 * 60 * 1000);
    for (const notify of subscribers) notify();
}

export function useTransfer(path) {
    const value = useSyncExternalStore(subscribe, () => transfer, () => null);
    return value?.path === path ? value : null;
}

export function hasNewCodes() {
    return transfer?.path === '/recovery-codes';
}

export function useTransferGuard(path, session) {
    useLayoutEffect(() => {
        if (!transfer) return;
        if (transfer.sessionId !== session?.id || (transfer.path !== path && transfer.from !== path)) {
            clearTransfer();
        } else if (transfer.path === path) {
            transfer.from = null;
        }
    }, [path, session]);
    useLayoutEffect(() => {
        window.addEventListener('pagehide', clearTransfer);
        window.addEventListener('popstate', clearTransfer);
        return () => {
            window.removeEventListener('pagehide', clearTransfer);
            window.removeEventListener('popstate', clearTransfer);
        };
    }, []);
}

export function validatePassword(password, confirmation) {
    const length = Array.from(password).length;
    if (!password.trim() || length < 15 || length > 256) {
        throw new Error('Choose a password with 15 to 256 characters.');
    }
    if (password !== confirmation) throw new Error('The passwords don’t match.');
}

function ensureSession(id) {
    if (id !== undefined && !isCurrentSession(id)) throw new DOMException('Session ended', 'AbortError');
}

export async function accountRequest(path, { body, method = 'POST', sessionId, signal }) {
    ensureSession(sessionId);
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    const proof = sessionId !== undefined ? getProof() : null;
    if (proof) headers[sessionHeader] = proof;
    let response, result;
    try {
        response = await fetch('/api/' + path, {
            method, headers, body: body && JSON.stringify(body),
            credentials: 'same-origin', cache: 'no-store', redirect: 'error',
            signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        });
        result = await response.json();
    } catch {
        signal.throwIfAborted();
        throw new Error(method === 'GET' ? 'Couldn’t load your sessions. Try again.' :
            'Couldn’t confirm the change. Check your connection. If you missed new codes, log in and replace them in Settings.');
    }
    signal.throwIfAborted();
    ensureSession(sessionId);
    if (response.status === 401 && proof && proof === getProof()) sessionRevoked(sessionId);
    if (response.status === 429) throw new Error('Too many attempts. Wait a minute and try again.');
    if (!response.ok || result?.ok !== true) throw new Error(result?.error || 'Couldn’t complete this request.');
    return result;
}

// A form has one operation at a time. Ignore continuations once the screen
// is gone, even when the browser had already received the response.
export function useSubmission() {
    const pending = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useLayoutEffect(() => () => {
        pending.current?.abort();
        pending.current = null;
    }, []);
    async function submit(event, work) {
        event.preventDefault();
        if (pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        const data = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        setError('');
        try {
            await work(data, controller.signal);
        } catch (err) {
            if (!controller.signal.aborted && err.name !== 'AbortError') setError(err.message);
        } finally {
            if (pending.current === controller) {
                pending.current = null;
                setBusy(false);
            }
        }
    }
    return { submit, busy, error };
}
