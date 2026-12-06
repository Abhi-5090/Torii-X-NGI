import { isAuthenticated } from '../../../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection } from '../../../../../../../lib/mongodb';
import { sanitizeDraft } from '../../../../../../../lib/site-schema';
import { toObjectId, claimImages, releaseImages } from '../../../../../../../lib/catalog-store';
import { coverImageId, draftCoverImageId } from '../../../../../../../lib/site-store';
import { json, unauthorized, readJson } from '../../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const notFound = () => json({ success: false, message: 'That process no longer exists. Please reload.' }, 404);

/**
 * "Save as Draft": keep the form as it stands, without checking it and
 * without touching what the website shows. "Save Changes" publishes it.
 */
export async function PUT(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const _id = toObjectId(params.id);
    if (!_id) return notFound();
    const form = sanitizeDraft(await readJson(request));
    if (!form) return json({ success: false, message: 'This draft could not be read (is it very large?).' }, 422);
    try {
        const collection = await getSelectionProcessesCollection();
        const now = new Date();
        const set = { draft: { form, savedAt: now }, updatedAt: now };
        const previous = await collection.findOneAndUpdate({ _id }, { $set: set }, { returnDocument: 'before', projection: { draft: 1, unpublished: 1 } });
        if (!previous) return notFound();
        // A never-published process is listed under the draft's name.
        if (previous.unpublished && form.name.trim()) await collection.updateOne({ _id }, { $set: { name: form.name.trim() } });
        const cover = coverImageId(form);
        if (cover) await claimImages([cover]);
        const old = draftCoverImageId(previous);
        if (old && old !== cover) await releaseImages([old]);
        return json({ success: true, savedAt: now });
    } catch (error) {
        console.error('[admin/site/processes/:id/draft] save failed:', error);
        return json({ success: false, message: 'Could not save the draft. Please try again.' }, 503);
    }
}

/** Discard the draft: the process goes back to what the website shows. */
export async function DELETE(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const _id = toObjectId(params.id);
    if (!_id) return notFound();
    try {
        const collection = await getSelectionProcessesCollection();
        const previous = await collection.findOneAndUpdate({ _id }, { $unset: { draft: '' } }, { returnDocument: 'before', projection: { draft: 1, unpublished: 1 } });
        if (!previous) return notFound();
        if (previous.unpublished) {
            // Nothing was ever published: discarding the draft removes the process.
            await collection.deleteOne({ _id, unpublished: true });
        }
        const old = draftCoverImageId(previous);
        if (old) await releaseImages([old]);
        return json({ success: true, removed: Boolean(previous.unpublished) });
    } catch (error) {
        console.error('[admin/site/processes/:id/draft] discard failed:', error);
        return json({ success: false, message: 'Could not discard the draft.' }, 503);
    }
}
