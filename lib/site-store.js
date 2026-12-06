// Server-side helpers for Admin → Website. SERVER ONLY — reaches the database
// (CLAUDE.md §8.7).
//
// Where things live:
//   ngi_settings 'site-sections'       { hidden: [sectionKey, …] }
//   ngi_settings 'site-hero'           the Who We Are content (one document)
//   ngi_settings 'selection-builtins'  { processes: [key, …] } — built-ins already copied
//   ngi_selection_processes            one document per process, stages embedded
// Hero photos an admin uploads go to ngi_catalog_images (the catalogue's
// picture store) and are released by lib/catalog-store.js releaseImages, which
// also checks the hero before deleting a picture.

import { getSettingsCollection, getSelectionProcessesCollection, getProcessRegistrationsCollection } from './mongodb';
import { NO_REGISTRATION } from './process-form-schema';
import { builtInProcesses, mergeProcesses, toSiteContent, builtInSiteContent, heroWithDefaults } from './site-view';
import { IMAGE_PREFIX } from './catalog-schema';

export const SECTIONS_ID = 'site-sections';
export const HERO_ID = 'site-hero';
const PROCESS_SEED_ID = 'selection-builtins';

const strip = ({ _id, ...rest }) => ({ ...rest, id: String(_id) });

async function readAll() {
    const settings = await getSettingsCollection();
    const [sections, hero, seed, processes] = await Promise.all([
        settings.findOne({ _id: SECTIONS_ID }),
        settings.findOne({ _id: HERO_ID }),
        settings.findOne({ _id: PROCESS_SEED_ID }),
        getSelectionProcessesCollection().then((c) => c.find({}).sort({ order: 1 }).toArray()),
    ]);
    return {
        hidden: sections?.hidden || [],
        hero: hero ? heroWithDefaults(hero) : null,
        processes: mergeProcesses(processes.map(strip), seed?.processes || []),
    };
}

/**
 * What the landing page renders. Never throws: if the database is unreachable
 * the site shows the content written in code with every section on.
 */
export async function getSiteContent() {
    try {
        return toSiteContent(await readAll());
    } catch (error) {
        console.error('[site] falling back to the built-in content:', error?.message || error);
        return builtInSiteContent();
    }
}

/** For the admin: every process (hidden ones too), the hero as stored or built in, and the hidden list. */
export async function getAdminSiteContent() {
    await seedBuiltInProcesses();
    const [{ hidden, hero, processes }, counts] = await Promise.all([readAll(), registrationCounts()]);
    return {
        hidden,
        hero: heroWithDefaults(hero),
        heroSaved: Boolean(hero),
        processes: processes.map((p) => ({
            id: p.id || null,
            key: p.key,
            name: p.name,
            subtitle: p.subtitle || '',
            badge: p.badge || '',
            intro: p.intro || '',
            visible: p.visible !== false,
            steps: p.steps || [],
            cover: p.cover?.src ? { src: p.cover.src } : null,
            registration: p.registration || { ...NO_REGISTRATION },
            registrations: (p.id && counts[p.id]) || 0,
            // "Save as Draft": the form as the admin left it (not on the site).
            draft: p.draft ? { form: p.draft.form, savedAt: p.draft.savedAt || null } : null,
            unpublished: p.unpublished === true,
            source: p.source || 'admin',
            updatedAt: p.updatedAt || null,
        })),
    };
}

/** { [processId]: number of registrations } for the admin list. */
async function registrationCounts() {
    const collection = await getProcessRegistrationsCollection();
    const rows = await collection.aggregate([{ $group: { _id: '$processId', n: { $sum: 1 } } }]).toArray();
    return Object.fromEntries(rows.map((r) => [r._id, r.n]));
}

/** Id of the uploaded cover a process uses, or null. */
export function coverImageId(process) {
    const src = process?.cover?.src;
    return typeof src === 'string' && src.startsWith(IMAGE_PREFIX) ? src.slice(IMAGE_PREFIX.length) : null;
}

/** Id of the uploaded cover a process's saved draft uses, or null. */
export const draftCoverImageId = (process) => coverImageId(process?.draft?.form);

/** Store the cover as { src, imageId } when it is an upload (looked up by id on release). */
export function withCoverImageId(process) {
    const id = coverImageId(process);
    if (!process.cover) return process;
    return { ...process, cover: id ? { src: process.cover.src, imageId: id } : { src: process.cover.src } };
}

/** Copy each built-in process into the database once; one deleted in the admin never returns. */
export async function seedBuiltInProcesses() {
    const settings = await getSettingsCollection();
    const seed = await settings.findOne({ _id: PROCESS_SEED_ID });
    const done = new Set(seed?.processes || []);
    const missing = builtInProcesses().filter((p) => !done.has(p.key));
    if (!missing.length) return;
    const collection = await getSelectionProcessesCollection();
    const now = new Date();
    for (const p of missing) {
        try {
            await collection.updateOne(
                { key: p.key },
                { $setOnInsert: { ...p, builtinId: p.key, source: 'builtin', createdAt: now, updatedAt: now } },
                { upsert: true }
            );
        } catch (error) {
            if (error?.code !== 11000) throw error; // another request copied it
        }
    }
    await settings.updateOne({ _id: PROCESS_SEED_ID }, { $addToSet: { processes: { $each: missing.map((p) => p.key) } } }, { upsert: true });
}

/** Ids of uploaded catalogue pictures a hero record uses. */
export function heroImageIds(hero) {
    return [...new Set((hero?.slides || [])
        .map((s) => s.image?.src)
        .filter((src) => typeof src === 'string' && src.startsWith(IMAGE_PREFIX))
        .map((src) => src.slice(IMAGE_PREFIX.length)))];
}

/** Store hero slide pictures as { src, imageId } for uploads, so they can be looked up by id. */
export function heroWithImageIds(hero) {
    return {
        ...hero,
        slides: hero.slides.map((s) => {
            const src = s.image.src;
            return { ...s, image: src.startsWith(IMAGE_PREFIX) ? { src, imageId: src.slice(IMAGE_PREFIX.length) } : { src } };
        }),
    };
}
