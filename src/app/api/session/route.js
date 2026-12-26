import { login, logout, verifyApiAuth } from '../../../lib/api-auth.js';
import { json } from '../../../lib/http.mjs';

export async function POST(request) {
    return login(request);
}

export async function GET(request) {
    const auth = await verifyApiAuth(request);
    return auth.error ?? json({ ok: true, version: auth.version, remaining: auth.remaining });
}

export async function DELETE(request) {
    return logout(request);
}
