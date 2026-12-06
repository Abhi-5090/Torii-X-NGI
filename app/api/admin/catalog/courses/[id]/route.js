import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getCatalogCoursesCollection, getCatalogProgramsCollection } from '../../../../../../lib/mongodb';
import { validateCourse } from '../../../../../../lib/catalog-schema';
import { toObjectId, withImageIds, imageIdsOf, claimImages, releaseImages } from '../../../../../../lib/catalog-store';
import { json, unauthorized, invalid, readJson, existingKeys, courseContext, checkImages, catalogChanged } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const badId = () => json({ success: false, message: 'Invalid course id.' }, 400);
const notFound = () => json({ success: false, message: 'Course not found.' }, 404);

/**
 * Edit a course. Same body as adding one; its key and card position stay.
 * Moon Coder's contest timeline (`contest`) is not part of the form and is
 * left exactly as it is.
 */
export async function PUT(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const id = toObjectId(params.id);
    if (!id) return badId();
    const body = await readJson(request);
    if (!body) return json({ success: false, message: 'Invalid request.' }, 400);
    try {
        const courses = await getCatalogCoursesCollection();
        const existing = await courses.findOne({ _id: id });
        if (!existing) return notFound();
        const { ok, errors, value } = validateCourse(body, courseContext(await existingKeys()));
        if (!ok) return invalid(errors);
        const record = withImageIds(value);
        const bad = await checkImages(record, 'journey');
        if (bad) return bad;

        await courses.updateOne({ _id: id }, { $set: { ...record, updatedAt: new Date() } });
        const now = imageIdsOf(record);
        await claimImages(now);
        await releaseImages(imageIdsOf(existing).filter((x) => !now.includes(x)));
        catalogChanged();
        return json({ success: true, message: 'Course updated.' });
    } catch (error) {
        console.error('[admin/catalog/courses/:id] edit failed:', error);
        return json({ success: false, message: 'Could not save the changes. Please try again.' }, 503);
    }
}

/** Show or hide the course's card in "Courses We Offer". JSON: { action: 'show' | 'hide' }. */
export async function PATCH(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const id = toObjectId(params.id);
    if (!id) return badId();
    const body = (await readJson(request)) || {};
    if (body.action !== 'show' && body.action !== 'hide') return json({ success: false, message: 'Unknown change.' }, 400);
    try {
        const courses = await getCatalogCoursesCollection();
        const result = await courses.updateOne({ _id: id }, { $set: { 'card.show': body.action === 'show', updatedAt: new Date() } });
        if (!result.matchedCount) return notFound();
        catalogChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/catalog/courses/:id] update failed:', error);
        return json({ success: false, message: 'Could not update the course.' }, 503);
    }
}

/**
 * Delete a course and take it out of every programme. Refused while it is
 * the only course of a programme that isn't Coming Soon — that programme's
 * Explore Syllabus would have nothing to open.
 */
export async function DELETE(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const id = toObjectId(params.id);
    if (!id) return badId();
    try {
        const courses = await getCatalogCoursesCollection();
        const existing = await courses.findOne({ _id: id });
        if (!existing) return notFound();
        const programs = await getCatalogProgramsCollection();
        const stranded = await programs
            .find({ courseKeys: [existing.key], status: { $ne: 'coming-soon' } }, { projection: { name: 1 } })
            .toArray();
        if (stranded.length) {
            const names = stranded.map((p) => p.name).join(', ');
            return json({
                success: false,
                message: `“${existing.title}” is the only course of ${names}. Add another course to it or set it to Coming Soon first.`,
            }, 409);
        }
        await programs.updateMany({ courseKeys: existing.key }, { $pull: { courseKeys: existing.key }, $set: { updatedAt: new Date() } });
        await courses.deleteOne({ _id: id });
        await releaseImages(imageIdsOf(existing));
        catalogChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/catalog/courses/:id] delete failed:', error);
        return json({ success: false, message: 'Could not delete the course.' }, 503);
    }
}
