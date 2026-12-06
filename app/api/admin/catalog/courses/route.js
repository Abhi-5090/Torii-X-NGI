import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getCatalogCoursesCollection } from '../../../../../lib/mongodb';
import { validateCourse } from '../../../../../lib/catalog-schema';
import { uniqueKey, withImageIds, imageIdsOf, claimImages } from '../../../../../lib/catalog-store';
import { json, unauthorized, invalid, readJson, existingKeys, courseContext, checkImages, catalogChanged } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Add a course (its card goes to the end of "Courses We Offer"). */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const body = await readJson(request);
    if (!body) return json({ success: false, message: 'Invalid request.' }, 400);
    try {
        const { ok, errors, value } = validateCourse(body, courseContext(await existingKeys()));
        if (!ok) return invalid(errors);
        const record = withImageIds(value);
        const bad = await checkImages(record, 'journey');
        if (bad) return bad;

        const courses = await getCatalogCoursesCollection();
        const last = await courses.find({}, { projection: { order: 1 } }).sort({ order: -1 }).limit(1).next();
        const now = new Date();
        const key = await uniqueKey(courses, value.title);
        await courses.insertOne({ ...record, key, source: 'admin', order: (last?.order ?? -1) + 1, createdAt: now, updatedAt: now });
        await claimImages(imageIdsOf(record));
        catalogChanged();
        return json({ success: true, message: 'Course added.', key }, 201);
    } catch (error) {
        console.error('[admin/catalog/courses] create failed:', error);
        return json({ success: false, message: 'Could not save the course. Please try again.' }, 503);
    }
}
