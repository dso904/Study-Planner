import { register } from '../../../lib/recovery.mjs';

export async function POST(request) {
    return register(request);
}
