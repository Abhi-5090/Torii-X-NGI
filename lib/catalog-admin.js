// Shared plumbing for the Admin → Programs & Courses API routes. SERVER ONLY.
//
// Every write goes through here so the rules are applied the same way from
// every route: validate with lib/catalog-schema.js, check uploaded pictures
// exist, keep image ownership tidy, and — after any change — refresh the home
// page and the registration intake cache, so the site and the form reflect
// the change on the next request rather than a minute later.

import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getCatalogProgramsCollection, getCatalogCoursesCollection } from './mongodb';
import { REGISTRATION_PROGRAMS } from './registration-schema';
import { CATALOG_ICON_KEYS } from '../components/ngi/catalog-icons';
import { clearIntakeCache, findMissingImage, imageIdsOf } from './catalog-store';

export const REGISTRATION_KEYS = REGISTRATION_PROGRAMS.map((p) => p.key);

export const json = (body, status = 200) => NextResponse.json(body, { status });
export const unauthorized = () => json({ success: false, message: 'Unauthorized' }, 401);
export const invalid = (errors, message = 'Please correct the highlighted fields.') => json({ success: false, message, errors }, 422);

export async function readJson(request) {
    try { return await request.json(); } catch { return null; }
}

/** Keys that exist right now, for cross-references in validation. */
export async function existingKeys() {
    const [programs, courses] = await Promise.all([getCatalogProgramsCollection(), getCatalogCoursesCollection()]);
    const [p, c] = await Promise.all([
        programs.find({}, { projection: { key: 1 } }).toArray(),
        courses.find({}, { projection: { key: 1 } }).toArray(),
    ]);
    return { programKeys: p.map((d) => d.key), courseKeys: c.map((d) => d.key) };
}

export const programContext = (keys) => ({ iconKeys: CATALOG_ICON_KEYS, registrationKeys: REGISTRATION_KEYS, courseKeys: keys.courseKeys });
export const courseContext = (keys) => ({ iconKeys: CATALOG_ICON_KEYS, programKeys: keys.programKeys });

/** An error response if a record points at an uploaded image that doesn't exist. */
export async function checkImages(record, field) {
    const missing = await findMissingImage(imageIdsOf(record));
    if (!missing) return null;
    return invalid({ [field]: 'An uploaded picture has expired. Please upload it again.' }, 'An uploaded picture has expired. Please upload it again.');
}

/** Call after any catalogue write. */
export function catalogChanged() {
    clearIntakeCache();
    try { revalidatePath('/'); } catch { /* outside a request (scripts) */ }
}

/** Save the full order of a collection. `ids` must list every record exactly once. */
export async function saveOrder(collection, ids, toObjectId) {
    const parsed = (Array.isArray(ids) ? ids : []).map(toObjectId);
    if (!parsed.length || parsed.some((x) => !x) || new Set(ids.map(String)).size !== ids.length) {
        return json({ success: false, message: 'Invalid order.' }, 400);
    }
    const total = await collection.countDocuments({});
    if (total !== parsed.length || (await collection.countDocuments({ _id: { $in: parsed } })) !== total) {
        return json({ success: false, message: 'The list changed meanwhile. Please reload and try again.' }, 409);
    }
    const now = new Date();
    await collection.bulkWrite(parsed.map((_id, order) => ({ updateOne: { filter: { _id }, update: { $set: { order, updatedAt: now } } } })));
    catalogChanged();
    return json({ success: true });
}
