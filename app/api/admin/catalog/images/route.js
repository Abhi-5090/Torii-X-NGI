import sharp from 'sharp';
import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getCatalogImagesCollection } from '../../../../../lib/mongodb';
import { IMAGE_PREFIX } from '../../../../../lib/catalog-schema';
import { sweepOrphanImages } from '../../../../../lib/catalog-store';
import { json, unauthorized } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// One picture per request, under Vercel's 4.5MB body limit.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
// Banners are wide photos; logos/icons and roadmap badges are small and often
// transparent. WebP keeps the alpha channel either way.
const BOXES = {
    banner: { width: 1600, height: 1000, fit: 'inside', withoutEnlargement: true },
    logo: { width: 600, height: 600, fit: 'inside', withoutEnlargement: true },
    // A selection-process cover: cropped to exactly 16:9 around the most
    // interesting part of the photo, so every carousel face is the same shape.
    cover: { width: 1600, height: 900, fit: 'cover', position: sharp.strategy.attention },
    // A selection-process attachment: a flyer / photo, or one page of a PDF
    // (drawn in the admin's browser). Kept whole, never cropped, sharp enough
    // to read on a large screen.
    page: { width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true },
};

/**
 * Upload a catalogue picture. multipart/form-data: `image` (the file) and
 * `kind` ('banner' | 'logo' | 'cover' | 'page'). Returns { src } to put in the form; the picture
 * is kept once a programme or course that uses it is saved.
 */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    let form;
    try { form = await request.formData(); } catch { return json({ success: false, message: 'Invalid upload.' }, 400); }
    const file = form.get('image');
    const box = BOXES[form.get('kind')] || BOXES.logo;
    if (!file || typeof file === 'string' || !file.size) return json({ success: false, message: 'Please choose a picture.' }, 422);
    if (file.size > MAX_UPLOAD_BYTES) return json({ success: false, message: 'That picture is too large. Please use one under 4MB.' }, 413);
    if (!/^image\//.test(file.type || '')) return json({ success: false, message: 'Please upload an image (PNG, JPG, WEBP or SVG).' }, 422);

    let out;
    try {
        out = await sharp(Buffer.from(await file.arrayBuffer()), { density: 300 })
            .rotate()
            .resize(box)
            .webp({ quality: 86, alphaQuality: 100 })
            .toBuffer({ resolveWithObject: true });
    } catch (error) {
        console.error('[admin/catalog/images] processing failed:', error);
        return json({ success: false, message: 'Could not read that picture. Please try a different file.' }, 400);
    }
    try {
        const images = await getCatalogImagesCollection();
        const result = await images.insertOne({
            data: out.data, contentType: 'image/webp', width: out.info.width, height: out.info.height, attached: false, createdAt: new Date(),
        });
        sweepOrphanImages().catch(() => {});
        return json({ success: true, src: `${IMAGE_PREFIX}${result.insertedId}`, width: out.info.width, height: out.info.height }, 201);
    } catch (error) {
        console.error('[admin/catalog/images] save failed:', error);
        return json({ success: false, message: 'Could not save the picture. Please try again.' }, 503);
    }
}
