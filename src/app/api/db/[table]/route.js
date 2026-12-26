import { database } from '../../../../lib/supabase-server.js';
import { verifyApiAuth } from '../../../../lib/api-auth.js';
import { handleDatabase } from '../../../../lib/database.mjs';

async function handle(request, { params }) {
    const auth = await verifyApiAuth(request);
    if (auth.error) return auth.error;
    const { table } = await params;
    return handleDatabase(request, table, database());
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
