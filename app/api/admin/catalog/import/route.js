import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { readCourseWorkbook } from '../../../../../lib/catalog-sheet';
import { json, unauthorized } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Read a filled-in course template (multipart `file`). Saves nothing: returns
 * the parsed fields for the course form to fill in, so the admin reviews them
 * and presses Save as usual.
 */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    let form;
    try { form = await request.formData(); } catch { return json({ success: false, message: 'Invalid upload.' }, 400); }
    const file = form.get('file');
    if (!file || typeof file === 'string' || !file.size) return json({ success: false, message: 'Please choose the Excel file.' }, 422);
    if (file.size > MAX_BYTES) return json({ success: false, message: 'That file is too large (max 4MB).' }, 413);
    if (!/\.xlsx$/i.test(file.name || '')) return json({ success: false, message: 'Please upload the .xlsx template.' }, 422);
    try {
        const result = await readCourseWorkbook(Buffer.from(await file.arrayBuffer()));
        if (result.error) return json({ success: false, message: result.error }, 422);
        return json({ success: true, ...result });
    } catch (error) {
        console.error('[admin/catalog/import] failed:', error);
        return json({ success: false, message: 'Could not read that file.' }, 500);
    }
}
