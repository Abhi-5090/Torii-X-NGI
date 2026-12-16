import { NextResponse } from 'next/server';
import { getSiteFile, safeFileName } from '../../../../../lib/site-files';

// Public — the original PDF of a selection-process attachment (a partner
// agreement, a brochure). Opens in the browser; ?download=1 saves it. Every
// upload gets a new id, so a URL's bytes never change.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
    try {
        const doc = await getSiteFile(params.id);
        // Only files a saved process uses are public.
        if (!doc?.data || doc.attached !== true) return new NextResponse('Not found', { status: 404 });
        const name = safeFileName(doc.name);
        const download = request.nextUrl.searchParams.get('download') === '1';
        return new NextResponse(doc.data.buffer ?? doc.data, {
            status: 200,
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Length': String(doc.size || (doc.data.buffer ?? doc.data).length),
                'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${name.replace(/"/g, '')}"`,
                'Cache-Control': 'public, max-age=31536000, immutable',
                'X-Content-Type-Options': 'nosniff',
            },
        });
    } catch (error) {
        console.error('[site/file] failed:', error);
        return new NextResponse('Server error', { status: 500 });
    }
}
