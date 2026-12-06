import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getCatalogProgramsCollection } from '../../../../../../lib/mongodb';
import { toObjectId } from '../../../../../../lib/catalog-store';
import { json, unauthorized, readJson, saveOrder } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Save the carousel order. JSON: { ids: [programmeId, …] } — every programme, in order. */
export async function PUT(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const body = (await readJson(request)) || {};
    try {
        return await saveOrder(await getCatalogProgramsCollection(), body.ids, toObjectId);
    } catch (error) {
        console.error('[admin/catalog/programs/order] failed:', error);
        return json({ success: false, message: 'Could not save the order.' }, 503);
    }
}
