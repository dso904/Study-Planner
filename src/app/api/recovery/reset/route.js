import { resetPassword } from '../../../../lib/recovery.mjs';

export async function POST(request) {
    return resetPassword(request);
}
