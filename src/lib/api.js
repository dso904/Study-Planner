'use client';

import { toast } from 'sonner';
import { createSync } from './sync.mjs';
import { sessionHeader } from './session-policy.js';

// Browsers limit the total outstanding keepalive payload for a page. Bulk actions
// must still be sent when other writes have already used that budget.
let outstandingBytes = 0;

async function request(ticket, signal, table, method = 'GET', record, cursor) {
    const proof = ticket.proof;
    if (!proof) throw new Error('Please sign in again.');
    const body = record && JSON.stringify(record);
    const bytes = body ? new TextEncoder().encode(body).length : 0;
    const keepalive = bytes > 0 && outstandingBytes + bytes <= 60000;
    if (keepalive) outstandingBytes += bytes;
    try {
        const path = '/api/db/' + table + (cursor ? '?after=' + encodeURIComponent(cursor) + '&batch=1' : '');
        const response = await fetch(path, {
            method, credentials: 'same-origin', cache: 'no-store',
            signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), body, keepalive,
            headers: { [sessionHeader]: proof, ...(body && { 'Content-Type': 'application/json' }) },
        });
        if (response.status === 401 && proof === ticket.proof && !signal.aborted) ticket.expire();
        const result = await response.json();
        signal.throwIfAborted();
        if (response.status === 409) return { conflict: result.error, data: result.data };
        if (!response.ok) throw new Error(result.error || 'Request failed');
        return result;
    } finally {
        if (keepalive) outstandingBytes -= bytes;
    }
}

export function createPlannerSync(ticket) {
    const controller = new AbortController();
    const send = request.bind(null, ticket, controller.signal);
    return createSync({
        readSnapshot: () => send('snapshot'),
        read: (table, cursor) => send(table, 'GET', undefined, cursor),
        send,
        cancel: () => controller.abort(),
        report(table, message) {
            toast.error('Failed to save changes to ' + table, { description: message });
        },
    });
}
