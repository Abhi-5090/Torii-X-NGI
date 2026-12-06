import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getCatalogProgramsCollection } from '../../../../../lib/mongodb';
import { validateProgram } from '../../../../../lib/catalog-schema';
import { uniqueKey, withImageIds, imageIdsOf, claimImages } from '../../../../../lib/catalog-store';
import { json, unauthorized, invalid, readJson, existingKeys, programContext, checkImages, catalogChanged } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Add a programme (placed at the end of the carousel). */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const body = await readJson(request);
    if (!body) return json({ success: false, message: 'Invalid request.' }, 400);
    try {
        const keys = await existingKeys();
        const { ok, errors, value } = validateProgram(body, programContext(keys));
        if (!ok) return invalid(errors);
        const record = withImageIds(value);
        const bad = await checkImages(record, 'banner');
        if (bad) return bad;

        const programs = await getCatalogProgramsCollection();
        const last = await programs.find({}, { projection: { order: 1 } }).sort({ order: -1 }).limit(1).next();
        const now = new Date();
        const key = await uniqueKey(programs, value.name);
        await programs.insertOne({ ...record, key, source: 'admin', order: (last?.order ?? -1) + 1, createdAt: now, updatedAt: now });
        await claimImages(imageIdsOf(record));
        catalogChanged();
        return json({ success: true, message: 'Programme added.', key }, 201);
    } catch (error) {
        console.error('[admin/catalog/programs] create failed:', error);
        return json({ success: false, message: 'Could not save the programme. Please try again.' }, 503);
    }
}
