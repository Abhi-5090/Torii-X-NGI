import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getSettingsCollection } from '../../../../../lib/mongodb';
import { validateSections } from '../../../../../lib/site-schema';
import { SECTIONS_ID } from '../../../../../lib/site-store';
import { siteChanged } from '../../../../../lib/site-admin';
import { json, unauthorized, invalid, readJson } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Which landing-page sections are switched off. JSON: { hidden: [sectionKey, …] }. */
export async function PUT(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const { ok, value, errors } = validateSections((await readJson(request)) || {});
    if (!ok) return invalid(errors, errors.hidden);
    try {
        const settings = await getSettingsCollection();
        await settings.updateOne({ _id: SECTIONS_ID }, { $set: { hidden: value.hidden, updatedAt: new Date() } }, { upsert: true });
        siteChanged();
        return json({ success: true, hidden: value.hidden });
    } catch (error) {
        console.error('[admin/site/sections] save failed:', error);
        return json({ success: false, message: 'Could not save. Please try again.' }, 503);
    }
}
