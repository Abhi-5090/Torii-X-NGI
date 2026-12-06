import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getCatalogCoursesCollection } from '../../../../../../lib/mongodb';
import { toObjectId } from '../../../../../../lib/catalog-store';
import { json, unauthorized, readJson, saveOrder } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Save the "Courses We Offer" card order. JSON: { ids: [courseId, …] } — every course, in order. */
export async function PUT(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const body = (await readJson(request)) || {};
    try {
        return await saveOrder(await getCatalogCoursesCollection(), body.ids, toObjectId);
    } catch (error) {
        console.error('[admin/catalog/courses/order] failed:', error);
        return json({ success: false, message: 'Could not save the order.' }, 503);
    }
}
