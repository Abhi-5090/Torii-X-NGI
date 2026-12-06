import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { storeUploadedList, listSummary } from '../../../../../lib/eligibility-store';
import { ELIGIBILITY_LIMITS } from '../../../../../lib/process-form-schema';
import { json, unauthorized } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Upload an eligibility list. multipart/form-data: `file` (.xlsx or .csv).
 * The sheet is read, stored as a new list and summarised (columns, count,
 * the USN / name / branch columns guessed, the first rows). It is used once a
 * process that points at it is saved; unused lists are swept after a day.
 */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    let form;
    try { form = await request.formData(); } catch { return json({ success: false, message: 'Invalid upload.' }, 400); }
    const file = form.get('file');
    if (!file || typeof file === 'string' || !file.size) return json({ success: false, message: 'Please choose the Excel file.' }, 422);
    if (file.size > ELIGIBILITY_LIMITS.fileBytes) return json({ success: false, message: 'That file is larger than 4 MB. Remove extra sheets or columns and try again.' }, 413);
    const name = String(file.name || 'eligibility-list.xlsx');
    if (!/\.(xlsx|csv|xls)$/i.test(name)) return json({ success: false, message: 'Please upload an Excel (.xlsx) or CSV file.' }, 422);
    try {
        const list = await storeUploadedList(Buffer.from(await file.arrayBuffer()), name);
        return json({ success: true, list: listSummary(list) }, 201);
    } catch (error) {
        // readSheet() throws messages written for the admin.
        if (error && !error.code && error.message && !/mongo/i.test(error.name || '')) {
            return json({ success: false, message: error.message }, 422);
        }
        console.error('[admin/site/eligibility] upload failed:', error);
        return json({ success: false, message: 'Could not save the list. Please try again.' }, 503);
    }
}
