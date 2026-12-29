import { handleDatabase } from '../../../../lib/database.mjs';

async function handle(request, { params }) {
    const { table } = await params;
    return handleDatabase(request, table);
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
