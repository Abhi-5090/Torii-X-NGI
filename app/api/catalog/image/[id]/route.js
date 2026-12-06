import { NextResponse } from 'next/server';
import { getCatalogImagesCollection } from '../../../../../lib/mongodb';
import { toObjectId } from '../../../../../lib/catalog-store';

// Public — a banner, logo or roadmap picture uploaded in Admin → Programs &
// Courses. Every upload gets a new id, so a URL's bytes never change.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
    const id = toObjectId(params.id);
    if (!id) return new NextResponse('Not found', { status: 404 });
    try {
        const images = await getCatalogImagesCollection();
        const doc = await images.findOne({ _id: id }, { projection: { data: 1, contentType: 1 } });
        if (!doc?.data) return new NextResponse('Not found', { status: 404 });
        return new NextResponse(doc.data.buffer ?? doc.data, {
            status: 200,
            headers: {
                'Content-Type': doc.contentType || 'image/webp',
                'Cache-Control': 'public, max-age=31536000, immutable',
                'X-Content-Type-Options': 'nosniff',
            },
        });
    } catch (error) {
        console.error('[catalog/image] failed:', error);
        return new NextResponse('Server error', { status: 500 });
    }
}
