import { changeName, manageAccount } from '../../../lib/account.mjs';

export async function PATCH(request) {
    return changeName(request);
}

export async function DELETE(request) {
    return manageAccount(request, 'delete');
}
