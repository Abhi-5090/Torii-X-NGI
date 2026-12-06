import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getList, rekeyList, listSummary } from '../../../../../../lib/eligibility-store';
import { json, unauthorized, readJson } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const gone = () => json({ success: false, message: 'This eligibility list has expired. Please upload the Excel again.' }, 404);

/** What the builder shows about a list (columns, count, first rows). */
export async function GET(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    try {
        const list = await getList(params.listId);
        return list ? json({ success: true, list: listSummary(list) }) : gone();
    } catch (error) {
        console.error('[admin/site/eligibility/:id] read failed:', error);
        return json({ success: false, message: 'Could not read the list.' }, 503);
    }
}

/**
 * Use a different column as the USN. JSON: { usnColumn }. Returns a NEW list
 * (the old one is left as it is, in case a live process uses it).
 */
export async function PATCH(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const body = (await readJson(request)) || {};
    try {
        const list = await rekeyList(params.listId, String(body.usnColumn || ''));
        return list ? json({ success: true, list: listSummary(list) }) : gone();
    } catch (error) {
        if (error?.message === 'That column is not in the list.') return json({ success: false, message: error.message }, 422);
        console.error('[admin/site/eligibility/:id] rekey failed:', error);
        return json({ success: false, message: 'Could not change the USN column.' }, 503);
    }
}
