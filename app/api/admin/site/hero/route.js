import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getSettingsCollection } from '../../../../../lib/mongodb';
import { validateHero } from '../../../../../lib/site-schema';
import { HERO_ID, heroImageIds, heroWithImageIds } from '../../../../../lib/site-store';
import { findMissingImage, claimImages, releaseImages } from '../../../../../lib/catalog-store';
import { siteChanged } from '../../../../../lib/site-admin';
import { json, unauthorized, invalid, readJson } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Save the whole Who We Are section (one document — the hero is edited as a whole). */
export async function PUT(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const { ok, value, errors } = validateHero((await readJson(request)) || {});
    if (!ok) return invalid(errors);
    const hero = heroWithImageIds(value);
    try {
        const ids = heroImageIds(hero);
        const missing = await findMissingImage(ids);
        if (missing) {
            const i = hero.slides.findIndex((s) => s.image.imageId === missing);
            return invalid({ [`slides.${i}.image`]: 'This photo has expired. Please upload it again.' }, 'An uploaded photo has expired. Please upload it again.');
        }
        const settings = await getSettingsCollection();
        const before = await settings.findOne({ _id: HERO_ID });
        await settings.updateOne({ _id: HERO_ID }, { $set: { ...hero, updatedAt: new Date() } }, { upsert: true });
        await claimImages(ids);
        // Photos the previous version used and this one doesn't.
        await releaseImages(heroImageIds(before).filter((id) => !ids.includes(id)));
        siteChanged();
        return json({ success: true });
    } catch (error) {
        console.error('[admin/site/hero] save failed:', error);
        return json({ success: false, message: 'Could not save. Please try again.' }, 503);
    }
}
