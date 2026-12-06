import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection } from '../../../../../../lib/mongodb';
import { sanitizeDraft } from '../../../../../../lib/site-schema';
import { NO_REGISTRATION } from '../../../../../../lib/process-form-schema';
import { uniqueKey, claimImages } from '../../../../../../lib/catalog-store';
import { coverImageId } from '../../../../../../lib/site-store';
import { json, unauthorized, readJson } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * "Save as Draft" on a process that has never been saved: creates it as an
 * unpublished, hidden process holding only the draft. The website and the
 * registration endpoint ignore it until "Save Changes" publishes it.
 */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const form = sanitizeDraft(await readJson(request));
    if (!form) return json({ success: false, message: 'This draft could not be read (is it very large?).' }, 422);
    try {
        const collection = await getSelectionProcessesCollection();
        const last = await collection.find({}, { projection: { order: 1 } }).sort({ order: -1 }).limit(1).next();
        const now = new Date();
        const name = form.name.trim() || 'Untitled draft';
        const result = await collection.insertOne({
            key: await uniqueKey(collection, name),
            name,
            subtitle: '', badge: '', intro: '', cover: null,
            visible: false,
            unpublished: true,
            steps: [],
            registration: { ...NO_REGISTRATION },
            draft: { form, savedAt: now },
            order: (last?.order ?? -1) + 1,
            source: 'admin',
            createdAt: now,
            updatedAt: now,
        });
        const cover = coverImageId(form);
        if (cover) await claimImages([cover]);
        return json({ success: true, id: String(result.insertedId), savedAt: now }, 201);
    } catch (error) {
        console.error('[admin/site/processes/draft] create failed:', error);
        return json({ success: false, message: 'Could not save the draft. Please try again.' }, 503);
    }
}
