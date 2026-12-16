import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection, getProcessRegistrationsCollection } from '../../../../../../lib/mongodb';
import { validateProcess } from '../../../../../../lib/site-schema';
import { toObjectId } from '../../../../../../lib/catalog-store';
import { withCoverImageId, missingUploads, settleUploads } from '../../../../../../lib/site-store';
import { siteChanged } from '../../../../../../lib/site-admin';
import { deleteProcessFiles } from '../../../../../../lib/registration-files';
import { resolveEligibility, resolveResults } from '../../../../../../lib/eligibility-store';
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
        // Each stage's results sheet must still exist too.
        const res = await resolveResults(value.steps);
        if (res.errors) return invalid(res.errors, 'A results sheet has expired. Please upload it again.');
        const record = withCoverImageId({ ...value, steps: res.steps, registration: elig.registration });
        // The cover, the attachments' pages and PDFs must still exist.
        const missing = await missingUploads(record);
        if (missing) return invalid(missing.errors, missing.message);
        const collection = await getSelectionProcessesCollection();
        const previous = await collection.findOneAndUpdate(
            { _id },
            // `badge`: the old cover status badge, replaced by attachments.
            { $set: { ...record, updatedAt: new Date() }, $unset: { draft: '', unpublished: '', badge: '' } },
            { returnDocument: 'before' }
        );
        if (!previous) return notFound();
        // Keep what the published version uses; let go of what the old version and its draft used.
        await settleUploads([record], [previous, previous.draft?.form].filter(Boolean));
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
        const doc = await collection.findOne({ _id }, { projection: { cover: 1, attachments: 1, draft: 1 } });
        if (!doc) return notFound();
        const result = await collection.deleteOne({ _id });
        if (!result.deletedCount) return notFound();
        await (await getProcessRegistrationsCollection()).deleteMany({ processId: params.id });
        await deleteProcessFiles(params.id);
        await settleUploads([], [doc, doc.draft?.form].filter(Boolean));
        siteChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/site/processes/:id] delete failed:', error);
        return json({ success: false, message: 'Could not delete the process.' }, 503);
    }
}
