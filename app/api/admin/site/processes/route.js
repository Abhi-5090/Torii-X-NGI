import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection } from '../../../../../lib/mongodb';
import { validateProcess } from '../../../../../lib/site-schema';
import { uniqueKey } from '../../../../../lib/catalog-store';
import { withCoverImageId, missingUploads, settleUploads } from '../../../../../lib/site-store';
import { siteChanged } from '../../../../../lib/site-admin';
import { resolveEligibility, resolveResults } from '../../../../../lib/eligibility-store';
import { json, unauthorized, invalid, readJson } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Add a selection process (appended after the others). */
export async function POST(request) {
    if (!isAuthenticated(request)) return unauthorized();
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
        const last = await collection.find({}, { projection: { order: 1 } }).sort({ order: -1 }).limit(1).next();
        const now = new Date();
        const doc = { ...record, key: await uniqueKey(collection, value.name), order: (last?.order ?? -1) + 1, source: 'admin', createdAt: now, updatedAt: now };
        const result = await collection.insertOne(doc);
        await settleUploads([record]);
        siteChanged();
        return json({ success: true, id: String(result.insertedId) }, 201);
    } catch (error) {
        console.error('[admin/site/processes] create failed:', error);
        return json({ success: false, message: 'Could not save the process. Please try again.' }, 503);
    }
}
