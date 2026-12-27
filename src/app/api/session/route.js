import { login, logout, renewSession, verifyApiAuth } from '../../../lib/api-auth.js';
import { json } from '../../../lib/http.mjs';

export async function POST(request) {
    return login(request);
}

export async function GET(request) {
    const auth = await verifyApiAuth(request);
    return auth.error ?? json({
        ok: true, version: auth.version, remaining: auth.remaining,
        renewable: auth.absoluteRemaining > auth.remaining + 1,
    });
}

export async function DELETE(request) {
    return logout(request);
}

export async function PATCH(request) {
    return renewSession(request);
}
