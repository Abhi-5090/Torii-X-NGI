import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { ATTACHMENT_LIMITS } from '../../../../../lib/attachment-schema';
import { storeSiteFile } from '../../../../../lib/site-files';
import { json, unauthorized } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Upload the original PDF of a process attachment (offered to students as
 * "Download"). multipart/form-data: `file`. Returns { src, name, size }; it is
 * kept once a process (or draft) that uses it is saved, else swept after a day.
 */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    let form;
    try { form = await request.formData(); } catch { return json({ success: false, message: 'Invalid upload.' }, 400); }
    const file = form.get('file');
    if (!file || typeof file === 'string' || !file.size) return json({ success: false, message: 'Please choose a PDF.' }, 422);
    if (file.size > ATTACHMENT_LIMITS.fileBytes) return json({ success: false, message: 'That PDF is larger than 4 MB, so it cannot be offered as a download.' }, 413);
    const buf = Buffer.from(await file.arrayBuffer());
    // By its contents, not its name.
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') return json({ success: false, message: 'That file is not a PDF.' }, 422);
    try {
        const src = await storeSiteFile(buf, file.name);
        return json({ success: true, src, name: file.name, size: buf.length }, 201);
    } catch (error) {
        console.error('[admin/site/files] save failed:', error);
        return json({ success: false, message: 'Could not save the PDF. Please try again.' }, 503);
    }
}
