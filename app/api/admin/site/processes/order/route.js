import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection } from '../../../../../../lib/mongodb';
import { toObjectId } from '../../../../../../lib/catalog-store';
import { siteChanged } from '../../../../../../lib/site-admin';
import { json, unauthorized, readJson, saveOrder } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Save the rotation order. JSON: { ids: [processId, …] } — every process, in order. */
export async function PUT(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const body = (await readJson(request)) || {};
    try {
        const res = await saveOrder(await getSelectionProcessesCollection(), body.ids, toObjectId);
        siteChanged();
        return res;
    } catch (error) {
        console.error('[admin/site/processes/order] failed:', error);
        return json({ success: false, message: 'Could not save the order.' }, 503);
    }
}
