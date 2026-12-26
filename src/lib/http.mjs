export function json(body, status = 200, headers = {}) {
    return Response.json(body, {
        status,
        headers: { 'Cache-Control': 'private, no-store', Vary: 'Origin, Sec-Fetch-Site', ...headers },
    });
}

export function sameOrigin(request) {
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none') return false;
    const origin = request.headers.get('origin');
    if (!origin) return request.method === 'GET' || request.method === 'HEAD' || site === 'same-origin';
    try {
        const url = new URL(request.url);
        const host = request.headers.get('host') || url.host;
        const source = new URL(origin);
        return source.host === host && source.protocol === url.protocol;
    } catch {
        return false;
    }
}

// Enforce the limit on actual bytes, including chunked requests.
export async function readJson(request, limit = 64 * 1024) {
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return { error: json({ error: 'Expected application/json' }, 415) };
    }
    const tooLarge = () => ({ error: json({ error: 'Request too large' }, 413) });
    if (Number(request.headers.get('content-length')) > limit) return tooLarge();
    try {
        const reader = request.body.getReader();
        const decoder = new TextDecoder('utf-8', { fatal: true });
        let size = 0;
        let text = '';
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > limit) {
                await reader.cancel();
                return tooLarge();
            }
            text += decoder.decode(value, { stream: true });
        }
        const body = JSON.parse(text + decoder.decode());
        if (body && typeof body === 'object' && !Array.isArray(body)) return { body };
    } catch {
        // Do not echo request contents or parser diagnostics.
    }
    return { error: json({ error: 'Invalid JSON object' }, 400) };
}
