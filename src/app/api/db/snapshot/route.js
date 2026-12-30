import { plannerSnapshot } from '../../../../lib/database.mjs';

export async function GET(request) {
    return plannerSnapshot(request);
}
