import { listSessions, manageAccount } from '../../../../lib/account.mjs';

export async function GET(request) {
    return listSessions(request);
}

export async function DELETE(request) {
    return manageAccount(request, 'revoke');
}
