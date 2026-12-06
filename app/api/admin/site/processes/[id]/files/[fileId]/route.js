import { NextResponse } from 'next/server';
import { isAuthenticated } from '../../../../../../../../lib/dashboard-auth';
import { getFile } from '../../../../../../../../lib/registration-files';
import { json, unauthorized } from '../../../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * A file a student uploaded (their resume…), for the admin only. Opens in the
 * browser (PDF, image); ?download=1 saves it, named after the registration.
 */
export async function GET(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    let file;
    try {
        file = await getFile(params.id, params.fileId);
    } catch (error) {
        console.error('[admin/site/processes/:id/files/:fileId] read failed:', error);
        return json({ success: false, message: 'Could not read the file.' }, 503);
    }
    if (!file) return json({ success: false, message: 'That file no longer exists.' }, 404);
    const name = file.registrationId ? `${file.registrationId}-${file.name}` : file.name;
    const disposition = request.nextUrl.searchParams.get('download') ? 'attachment' : 'inline';
    return new NextResponse(file.data.buffer ?? file.data, {
        status: 200,
        headers: {
            'Content-Type': file.contentType,
            'Content-Length': String(file.size),
            'Content-Disposition': `${disposition}; filename="${name.replace(/"/g, '')}"`,
            // Only PDF / Word / image ever get here (checked by content on upload),
            // and the browser must not guess another type.
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, no-store',
        },
    });
}
