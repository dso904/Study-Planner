import { login, logout, sessionStatus } from '../../../lib/api-auth.js';

export async function POST(request) {
    return login(request);
}

export async function GET(request) {
    return sessionStatus(request);
}

export async function DELETE(request) {
    return logout(request);
}

export async function PATCH(request) {
    return sessionStatus(request, true);
}
