import { reorderSubjects } from '../../../../../lib/database.mjs';

export async function POST(request) {
    return reorderSubjects(request);
}
