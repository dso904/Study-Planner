import { manageAccount } from '../../../../lib/account.mjs';

export async function POST(request) {
    return manageAccount(request, 'sign-out-all');
}
