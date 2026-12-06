import { isAuthenticated } from '../../../../../../lib/dashboard-auth';
import { getCatalogProgramsCollection } from '../../../../../../lib/mongodb';
import { validateProgram, PROGRAM_STATUS_KEYS } from '../../../../../../lib/catalog-schema';
import { toObjectId, withImageIds, imageIdsOf, claimImages, releaseImages } from '../../../../../../lib/catalog-store';
import { json, unauthorized, invalid, readJson, existingKeys, programContext, checkImages, catalogChanged } from '../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const badId = () => json({ success: false, message: 'Invalid programme id.' }, 400);
const notFound = () => json({ success: false, message: 'Programme not found.' }, 404);

/** Edit a programme. Same body as adding one; its key and position stay. */
export async function PUT(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const id = toObjectId(params.id);
    if (!id) return badId();
    const body = await readJson(request);
    if (!body) return json({ success: false, message: 'Invalid request.' }, 400);
    try {
        const programs = await getCatalogProgramsCollection();
        const existing = await programs.findOne({ _id: id });
        if (!existing) return notFound();
        const { ok, errors, value } = validateProgram(body, programContext(await existingKeys()));
        if (!ok) return invalid(errors);
        const record = withImageIds(value);
        const bad = await checkImages(record, 'banner');
        if (bad) return bad;

        await programs.updateOne({ _id: id }, { $set: { ...record, updatedAt: new Date() } });
        const now = imageIdsOf(record);
        await claimImages(now);
        await releaseImages(imageIdsOf(existing).filter((x) => !now.includes(x)));
        catalogChanged();
        return json({ success: true, message: 'Programme updated.' });
    } catch (error) {
        console.error('[admin/catalog/programs/:id] edit failed:', error);
        return json({ success: false, message: 'Could not save the changes. Please try again.' }, 503);
    }
}

/**
 * Quick changes from the list. JSON:
 *   { action: 'show' | 'hide' }   — show or hide the card on the website
 *   { status: <status key> }      — change the registration status
 * The same cross-field rules as the full form apply (an open programme needs
 * a registration intake; anything but Coming Soon needs a course).
 */
export async function PATCH(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const id = toObjectId(params.id);
    if (!id) return badId();
    const body = (await readJson(request)) || {};
    try {
        const programs = await getCatalogProgramsCollection();
        const existing = await programs.findOne({ _id: id });
        if (!existing) return notFound();
        let set;
        if (body.action === 'show' || body.action === 'hide') {
            set = { visible: body.action === 'show' };
        } else if (PROGRAM_STATUS_KEYS.includes(body.status)) {
            if (body.status === 'open' && !existing.registrationKey) {
                return invalid({ status: 'Link this programme to a registration intake first (Edit → Registration intake).' }, 'Link this programme to a registration intake first (Edit → Registration intake).');
            }
            if (body.status !== 'coming-soon' && !(existing.courseKeys || []).length) {
                return invalid({ status: 'Add a course to this programme first — only Coming Soon works without one.' }, 'Add a course to this programme first — only Coming Soon works without one.');
            }
            set = { status: body.status };
        } else {
            return json({ success: false, message: 'Unknown change.' }, 400);
        }
        await programs.updateOne({ _id: id }, { $set: { ...set, updatedAt: new Date() } });
        catalogChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/catalog/programs/:id] update failed:', error);
        return json({ success: false, message: 'Could not update the programme.' }, 503);
    }
}

/** Delete a programme. Its courses stay (they may be in other programmes or shown as cards). */
export async function DELETE(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const id = toObjectId(params.id);
    if (!id) return badId();
    try {
        const programs = await getCatalogProgramsCollection();
        const existing = await programs.findOne({ _id: id });
        if (!existing) return notFound();
        await programs.deleteOne({ _id: id });
        await releaseImages(imageIdsOf(existing));
        catalogChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/catalog/programs/:id] delete failed:', error);
        return json({ success: false, message: 'Could not delete the programme.' }, 503);
    }
}
