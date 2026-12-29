import { verifyCode } from '../../../../lib/recovery.mjs';

export async function POST(request) {
    return verifyCode(request);
}
