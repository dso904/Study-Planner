'use client';

const handoffKey = 'planner-reload';
let proof = '';

export function getProof() {
    return proof;
}

export function setProof(value) {
    proof = value;
    if (!value) {
        try { sessionStorage.removeItem(handoffKey); } catch { /* Storage can be disabled. */ }
    }
}

// Keep the proof in memory. Only a direct reload can pick it up once from
// the outgoing document. A new tab, history restore or normal visit cannot.
export function takeReloadProof() {
    try {
        const saved = sessionStorage.getItem(handoffKey);
        sessionStorage.removeItem(handoffKey);
        if (!saved || performance.getEntriesByType('navigation')[0]?.type !== 'reload') return '';
        const value = JSON.parse(saved);
        if (Math.abs(performance.timeOrigin - value.time) < 10000 && typeof value.proof === 'string') {
            return value.proof;
        }
    } catch {
        // Storage may be disabled. A fresh sign-in is still available.
    }
    return '';
}

export function prepareReload() {
    try {
        sessionStorage.setItem(handoffKey, JSON.stringify({ time: Date.now(), proof }));
    } catch {
        // Without session storage a reload signs out.
    }
}
