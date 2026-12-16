// Server-side catalogue helpers (Admin → Programs & Courses). SERVER ONLY —
// reaches the database (§8.7).
//
// Records live in `ngi_catalog_programs` and `ngi_catalog_courses`, keyed by
// a stable `key` (programmes list their courses by key). Built-in records are
// copied in once from the code (source: 'builtin', builtinId = key); records
// created in the admin have source: 'admin'. Uploaded pictures live in
// `ngi_catalog_images` and are referenced as { src: '/api/catalog/image/<id>',
// imageId }.

import { ObjectId } from 'mongodb';
import {
    getCatalogProgramsCollection,
    getCatalogCoursesCollection,
    getCatalogImagesCollection,
    getSettingsCollection, getSelectionProcessesCollection,
} from './mongodb';
import { builtInCatalog, mergeCatalog, toSiteCatalog, intakeStatusFrom } from './catalog-view';
import { IMAGE_PREFIX, slugify } from './catalog-schema';

const SETTINGS_ID = 'catalog-builtins';
const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000;

export const toObjectId = (raw) => { try { return new ObjectId(String(raw)); } catch { return null; } };

const strip = ({ _id, ...rest }) => ({ ...rest, id: String(_id) });

// ── Reading ─────────────────────────────────────────────────────────────────

async function readDb() {
    const [programs, courses, settings] = await Promise.all([
        getCatalogProgramsCollection().then((c) => c.find({}).sort({ order: 1 }).toArray()),
        getCatalogCoursesCollection().then((c) => c.find({}).sort({ order: 1 }).toArray()),
        getSettingsCollection().then((c) => c.findOne({ _id: SETTINGS_ID })),
    ]);
    return {
        programs: programs.map(strip),
        courses: courses.map(strip),
        seededPrograms: settings?.programs || [],
        seededCourses: settings?.courses || [],
    };
}

/** Database records merged with any built-in record not copied in yet. Throws if the database is unreachable. */
export async function getMergedCatalog() {
    return mergeCatalog(await readDb());
}

/**
 * What the public page renders. Never throws: if the database is unreachable
 * the site shows the catalogue written in code rather than an empty section.
 */
export async function getSiteCatalog() {
    try {
        return toSiteCatalog(await getMergedCatalog());
    } catch (error) {
        console.error('[catalog] falling back to the built-in catalogue:', error?.message || error);
        return toSiteCatalog(builtInCatalog());
    }
}

// Registration reads this on every submit, so it is cached briefly. An admin
// change clears it at once (clearIntakeCache), so the next submit sees it.
let intakeCache = { at: 0, map: null };
const INTAKE_TTL_MS = 10 * 1000;

/**
 * { [registrationKey]: { open, intakeClosed } } from the catalogue — what
 * /api/register and /api/register/lookup enforce. If the database cannot be
 * read, returns {} so every intake falls back to the `open` flag written in
 * lib/registration-schema.js (all closed today), never to "open".
 */
export async function getIntakeStatusMap() {
    if (intakeCache.map && Date.now() - intakeCache.at < INTAKE_TTL_MS) return intakeCache.map;
    try {
        const { programs } = await getMergedCatalog();
        intakeCache = { at: Date.now(), map: intakeStatusFrom(programs) };
    } catch (error) {
        console.error('[catalog] intake status unavailable:', error?.message || error);
        return {};
    }
    return intakeCache.map;
}

export function clearIntakeCache() {
    intakeCache = { at: 0, map: null };
}

// ── Seeding ─────────────────────────────────────────────────────────────────

/**
 * Copy every built-in programme and course not yet in the database. Runs when
 * an admin opens Programs & Courses; each built-in record is copied once ever,
 * so one deleted in the admin never comes back.
 */
export async function seedBuiltInCatalog() {
    const settings = await getSettingsCollection();
    const doc = await settings.findOne({ _id: SETTINGS_ID });
    const seeded = { programs: new Set(doc?.programs || []), courses: new Set(doc?.courses || []) };
    const built = builtInCatalog();
    const now = new Date();
    const copied = { programs: [], courses: [] };

    for (const [kind, getCollection] of [['courses', getCatalogCoursesCollection], ['programs', getCatalogProgramsCollection]]) {
        const missing = built[kind].filter((r) => !seeded[kind].has(r.key));
        if (!missing.length) continue;
        const collection = await getCollection();
        for (const record of missing) {
            try {
                await collection.updateOne(
                    { key: record.key },
                    { $setOnInsert: { ...record, builtinId: record.key, source: 'builtin', createdAt: now, updatedAt: now } },
                    { upsert: true }
                );
            } catch (error) {
                if (error?.code !== 11000) throw error; // another request copied it
            }
            copied[kind].push(record.key);
        }
    }
    if (copied.programs.length || copied.courses.length) {
        await settings.updateOne(
            { _id: SETTINGS_ID },
            { $addToSet: { programs: { $each: copied.programs }, courses: { $each: copied.courses } } },
            { upsert: true }
        );
    }
    return copied;
}

/** A key nobody uses yet, from a name ("AI Engineer" -> "ai-engineer", "ai-engineer-2", …). */
export async function uniqueKey(collection, name) {
    const base = slugify(name);
    for (let n = 1; n < 200; n++) {
        const key = n === 1 ? base : `${base}-${n}`;
        if (!(await collection.findOne({ key }, { projection: { _id: 1 } }))) return key;
    }
    return `${base}-${Date.now().toString(36)}`;
}

// ── Images ──────────────────────────────────────────────────────────────────

const uploadedIdOf = (pic) => {
    if (!pic?.src || !pic.src.startsWith(IMAGE_PREFIX)) return null;
    return pic.src.slice(IMAGE_PREFIX.length);
};

/** Ids of uploaded images a programme or course uses. */
export function imageIdsOf(record = {}) {
    const pics = [record.banner, record.icon, record.card?.icon, ...(record.journey || []).map((n) => n.image)];
    return [...new Set(pics.map(uploadedIdOf).filter(Boolean))];
}

/** Normalise pictures to { src, imageId } for uploads and { src } for site files. */
export function withImageIds(record) {
    const fix = (pic) => {
        if (!pic) return pic;
        const id = uploadedIdOf(pic);
        const { imageId, ...rest } = pic;
        return id ? { ...rest, imageId: id } : rest;
    };
    return {
        ...record,
        ...(record.banner ? { banner: fix(record.banner) } : {}),
        ...(record.icon ? { icon: fix(record.icon) } : {}),
        ...(record.card ? { card: { ...record.card, icon: fix(record.card.icon) } } : {}),
        ...(record.journey ? { journey: record.journey.map((n) => ({ ...n, image: fix(n.image) })) } : {}),
    };
}

/** Every uploaded image in `ids` exists? Returns the first missing id, or null. */
export async function findMissingImage(ids) {
    if (!ids.length) return null;
    const images = await getCatalogImagesCollection();
    const objectIds = ids.map(toObjectId);
    if (objectIds.some((x) => !x)) return ids[objectIds.findIndex((x) => !x)];
    const found = await images.find({ _id: { $in: objectIds } }, { projection: { _id: 1 } }).toArray();
    const have = new Set(found.map((d) => String(d._id)));
    return ids.find((id) => !have.has(id)) || null;
}

/** Mark images as used, so the orphan sweep leaves them alone. */
export async function claimImages(ids) {
    if (!ids.length) return;
    const images = await getCatalogImagesCollection();
    await images.updateMany({ _id: { $in: ids.map(toObjectId).filter(Boolean) } }, { $set: { attached: true } });
}

/**
 * Delete images nothing references any more. The picture store is shared with
 * the Who We Are gallery (Admin → Website, settings doc 'site-hero') and the
 * selection-process covers and attachment pages, so those are checked too — otherwise saving a
 * programme could delete a photo the hero or a process still shows.
 */
export async function releaseImages(ids) {
    if (!ids.length) return;
    const [programs, courses, images, settings] = await Promise.all([
        getCatalogProgramsCollection(), getCatalogCoursesCollection(), getCatalogImagesCollection(), getSettingsCollection(),
    ]);
    const processes = await getSelectionProcessesCollection();
    for (const id of ids) {
        const used = await programs.countDocuments({ $or: [{ 'banner.imageId': id }, { 'icon.imageId': id }] })
            + await courses.countDocuments({ $or: [{ 'card.icon.imageId': id }, { 'journey.image.imageId': id }] })
            + await settings.countDocuments({ _id: 'site-hero', 'slides.image.imageId': id })
            + await processes.countDocuments({ $or: [
                { 'cover.imageId': id }, { 'draft.form.cover.src': `${IMAGE_PREFIX}${id}` },
                // A page of a process attachment (a flyer, a PDF's page), published or in a draft.
                { 'attachments.pages.src': `${IMAGE_PREFIX}${id}` }, { 'draft.form.attachments.pages.src': `${IMAGE_PREFIX}${id}` },
            ] });
        const oid = toObjectId(id);
        if (!used && oid) await images.deleteOne({ _id: oid });
    }
}

/** Uploads never saved into a record (abandoned forms), after a day. */
export async function sweepOrphanImages() {
    const images = await getCatalogImagesCollection();
    await images.deleteMany({ attached: false, createdAt: { $lt: new Date(Date.now() - ORPHAN_TTL_MS) } });
}

// ── Admin shapes ────────────────────────────────────────────────────────────

const adminCommon = (r) => ({
    id: r.id || (r._id ? String(r._id) : null),
    source: r.source || 'admin',
    order: r.order ?? 0,
    updatedAt: r.updatedAt || null,
});

export function toAdminProgram(r) {
    return {
        ...adminCommon(r),
        key: r.key,
        name: r.name,
        year: r.year || '',
        eligibilityNote: r.eligibilityNote || '',
        tagline: r.tagline || '',
        description: r.description || '',
        badge: r.badge || '',
        accent: r.accent,
        icon: r.icon,
        banner: r.banner,
        status: r.status,
        visible: r.visible !== false,
        registrationKey: r.registrationKey || '',
        whatWeOffer: Boolean(r.whatWeOffer),
        courseKeys: r.courseKeys || [],
    };
}

export function toAdminCourse(r) {
    return {
        ...adminCommon(r),
        key: r.key,
        title: r.title,
        level: r.level || '',
        prerequisites: r.prerequisites || '',
        overview: r.overview || '',
        outcomes: r.outcomes || [],
        journey: r.journey || [],
        modules: r.modules || [],
        hasContest: Boolean(r.contest),
        card: r.card,
    };
}
