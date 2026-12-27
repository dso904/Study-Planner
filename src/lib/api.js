'use client';

import { toast } from 'sonner';
import { createSync } from './sync.mjs';
import { sessionHeader } from './session-policy.js';
import { getProof } from './tab-session.js';

// Browsers limit the total outstanding keepalive payload for a page. Bulk actions
// must still be sent when other writes have already used that budget.
let outstandingBytes = 0;

async function request(table, method = 'GET', record, cursor) {
    const proof = getProof();
    if (!proof) throw new Error('Please sign in again.');
    const body = record && JSON.stringify(record);
    const bytes = body ? new TextEncoder().encode(body).length : 0;
    const keepalive = bytes > 0 && outstandingBytes + bytes <= 60000;
    if (keepalive) outstandingBytes += bytes;
    try {
        const path = '/api/db/' + table + (cursor ? '?after=' + encodeURIComponent(cursor) : '');
        const response = await fetch(path, {
            method, credentials: 'same-origin', cache: 'no-store',
            signal: AbortSignal.timeout(20000), body, keepalive,
            headers: { [sessionHeader]: proof, ...(body && { 'Content-Type': 'application/json' }) },
        });
        if (response.status === 401 && proof === getProof()) window.dispatchEvent(new Event('planner:expired'));
        const result = await response.json();
        if (response.status === 409) return { conflict: result.error, data: result.data };
        if (!response.ok) throw new Error(result.error || 'Request failed');
        return result;
    } finally {
        if (keepalive) outstandingBytes -= bytes;
    }
}

export const plannerSync = createSync({
    read: (table, cursor) => request(table, 'GET', undefined, cursor),
    send: request,
    report(table, message) {
        toast.error('Failed to save changes to ' + table, { description: message });
    },
});
