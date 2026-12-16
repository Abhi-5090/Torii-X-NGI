import { gunzipSync } from 'zlib';
import { isAuthenticated } from '../../../../../../../lib/dashboard-auth';
import { readListRows, saveEditedList, listSummary } from '../../../../../../../lib/eligibility-store';
import { json, unauthorized } from '../../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const gone = () => json({ success: false, message: 'This eligibility list has expired. Please upload the Excel again.' }, 404);

/**
 * The whole sheet for the editor, a page at a time:
 * ?offset=0&limit=5000 → { columns, usnColumn, total, rows: [[…], …] }.
 */
export async function GET(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const url = new URL(request.url);
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get('limit')) || 5000));
    try {
        const page = await readListRows(params.listId, offset, limit);
        if (!page) return gone();
        return json({ success: true, columns: page.list.columns, usnColumn: page.list.usnColumn, total: page.list.rows, offset, rows: page.rows });
    } catch (error) {
        console.error('[admin/site/eligibility/:id/rows] read failed:', error);
        return json({ success: false, message: 'Could not read the list.' }, 503);
    }
}

/**
 * Save the edited sheet: JSON { columns, usnColumn, rows } — gzipped by the
 * browser (header x-body-gzip: 1) so a big list stays under the host's body
 * limit. Returns the NEW list's summary; the process uses it once saved.
 */
export async function PUT(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    let body;
    try {
        const raw = Buffer.from(await request.arrayBuffer());
        const text = request.headers.get('x-body-gzip') === '1'
            ? gunzipSync(raw, { maxOutputLength: 64 * 1024 * 1024 }).toString('utf8')
            : raw.toString('utf8');
        body = JSON.parse(text);
    } catch {
        return json({ success: false, message: 'Could not read the changes. Please try again.' }, 400);
    }
    try {
        const list = await saveEditedList(params.listId, body);
        return list ? json({ success: true, list: listSummary(list) }) : gone();
    } catch (error) {
        if (error?.forAdmin) return json({ success: false, message: error.message }, 422);
        console.error('[admin/site/eligibility/:id/rows] save failed:', error);
        return json({ success: false, message: 'Could not save the list. Please try again.' }, 503);
    }
}
