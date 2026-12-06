import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection, getProcessRegistrationsCollection } from '../../../../../../lib/mongodb';
import { validateProcess } from '../../../../../../lib/site-schema';
import { toObjectId, findMissingImage, claimImages, releaseImages } from '../../../../../../lib/catalog-store';
import { coverImageId, withCoverImageId, draftCoverImageId } from '../../../../../../lib/site-store';
import { siteChanged } from '../../../../../../lib/site-admin';
import { deleteProcessFiles } from '../../../../../../lib/registration-files';
import { resolveEligibility } from '../../../../../../lib/eligibility-store';
import { json, unauthorized, invalid, readJson } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const notFound = () => json({ success: false, message: 'That process no longer exists. Please reload.' }, 404);

/**
 * Publish a process: replace it with the validated form (name, cover, every
 * stage, the registration form). Also how a draft is published — the saved
 * draft is cleared and a never-published process becomes a real one.
 */
export async function PUT(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const _id = toObjectId(params.id);
    if (!_id) return notFound();
    const { ok, value, errors } = validateProcess((await readJson(request)) || {});
    if (!ok) return invalid(errors);
    try {
        // An eligibility list must still exist; its details come from the database.
        const elig = await resolveEligibility(value.registration);
        if (elig.errors) return invalid(elig.errors, 'The eligibility list has expired. Please upload it again.');
        const record = withCoverImageId({ ...value, registration: elig.registration });
        const cover = coverImageId(record);
        if (cover && await findMissingImage([cover])) {
            return invalid({ cover: 'This picture has expired. Please upload it again.' }, 'The cover picture has expired. Please upload it again.');
        }
        const collection = await getSelectionProcessesCollection();
        const previous = await collection.findOneAndUpdate(
            { _id },
            { $set: { ...record, updatedAt: new Date() }, $unset: { draft: '', unpublished: '' } },
            { returnDocument: 'before' }
        );
        if (!previous) return notFound();
        if (cover) await claimImages([cover]);
        const stale = [coverImageId(previous), draftCoverImageId(previous)].filter((x) => x && x !== cover);
        if (stale.length) await releaseImages([...new Set(stale)]);
        siteChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/site/processes/:id] save failed:', error);
        return json({ success: false, message: 'Could not save the process. Please try again.' }, 503);
    }
}

/** Show or hide on the website. JSON: { action: 'show' | 'hide' }. */
export async function PATCH(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const _id = toObjectId(params.id);
    if (!_id) return notFound();
    const body = (await readJson(request)) || {};
    if (!['show', 'hide'].includes(body.action)) return json({ success: false, message: 'Unknown action.' }, 400);
    try {
        const collection = await getSelectionProcessesCollection();
        if (body.action === 'show') {
            const doc = await collection.findOne({ _id }, { projection: { unpublished: 1 } });
            if (doc?.unpublished) return json({ success: false, message: 'This process is still a draft. Open it and click “Save Changes” to publish it.' }, 409);
        }
        const result = await collection.updateOne({ _id }, { $set: { visible: body.action === 'show', updatedAt: new Date() } });
        if (!result.matchedCount) return notFound();
        siteChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/site/processes/:id] patch failed:', error);
        return json({ success: false, message: 'Could not update the process.' }, 503);
    }
}

/**
 * Delete a process for good (a built-in one is not copied back), with every
 * registration students sent for it — the admin is warned and shown the count
 * first.
 */
export async function DELETE(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const _id = toObjectId(params.id);
    if (!_id) return notFound();
    try {
        const collection = await getSelectionProcessesCollection();
        const doc = await collection.findOne({ _id }, { projection: { cover: 1, draft: 1 } });
        if (!doc) return notFound();
        const result = await collection.deleteOne({ _id });
        if (!result.deletedCount) return notFound();
        await (await getProcessRegistrationsCollection()).deleteMany({ processId: params.id });
        await deleteProcessFiles(params.id);
        const pictures = [coverImageId(doc), draftCoverImageId(doc)].filter(Boolean);
        if (pictures.length) await releaseImages([...new Set(pictures)]);
        siteChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/site/processes/:id] delete failed:', error);
        return json({ success: false, message: 'Could not delete the process.' }, 503);
    }
}
