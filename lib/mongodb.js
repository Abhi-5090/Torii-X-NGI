import { MongoClient } from 'mongodb';

// Vercel runs each API route in a short-lived serverless function, and dev mode
// hot-reloads modules on every edit. Both would open a brand new pool per
// invocation and quickly exhaust the Atlas connection limit, so the client
// promise is cached on globalThis and reused across invocations/reloads.

const DB_NAME = process.env.MONGODB_DB || 'ngi';
const COLLECTION_NAME = process.env.MONGODB_COLLECTION || 'ngi_registrations';

const options = {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 15000,
    retryWrites: true
};

let cached = globalThis.__ngiMongo;
if (!cached) {
    cached = globalThis.__ngiMongo = { clientPromise: null, indexesReady: null };
}

function getClientPromise() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('MONGODB_URI is not set. Add it to .env.local locally and to the Vercel project environment variables.');
    }
    if (!cached.clientPromise) {
        // Note: connect() failures must clear the cache, otherwise a single
        // startup blip would leave every later request stuck on a dead promise.
        cached.clientPromise = new MongoClient(uri, options).connect().catch((error) => {
            cached.clientPromise = null;
            throw error;
        });
    }
    return cached.clientPromise;
}

// Uniqueness used to be global (one roll number / email across every program).
// Moon Coder re-enrols students who already hold a SkillUp Coder record, so the
// constraint is now per program: the same student may appear once per intake.
// The old single-field indexes must go first or the second registration would
// still be rejected.
const LEGACY_INDEXES = ['uniq_rollNumber', 'uniq_collegeEmail'];

async function ensureRegistrationIndexes(collection) {
    // indexes() throws NamespaceNotFound on a brand-new deployment where the
    // collection has not been created yet — treat that as "no indexes".
    const existing = await collection.indexes().catch(() => []);
    const names = new Set(existing.map((index) => index.name));
    for (const name of LEGACY_INDEXES) {
        if (names.has(name)) await collection.dropIndex(name);
    }
    await Promise.all([
        collection.createIndex({ programCode: 1, rollNumber: 1 }, { unique: true, name: 'uniq_program_rollNumber' }),
        collection.createIndex({ programCode: 1, collegeEmail: 1 }, { unique: true, name: 'uniq_program_collegeEmail' }),
        collection.createIndex({ registrationId: 1 }, { unique: true, name: 'uniq_registrationId' }),
        collection.createIndex({ createdAt: -1 }, { name: 'idx_createdAt' }),
        // The admin analytics filter one program and sort/range on createdAt.
        collection.createIndex({ programCode: 1, createdAt: -1 }, { name: 'idx_program_createdAt' })
    ]);
}

/**
 * Returns the registrations collection, ensuring the uniqueness indexes exist.
 * Index creation is idempotent and cached, so it costs one round trip per
 * cold start rather than one per request.
 */
export async function getRegistrationsCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(COLLECTION_NAME);

    // Keyed per index-layout version: the cache lives on globalThis and survives
    // dev hot-reloads, so a renamed key is what makes a long-running dev server
    // actually run a new migration instead of reusing the old resolved promise.
    if (!cached.registrationIndexesV3) {
        cached.registrationIndexesV3 = ensureRegistrationIndexes(collection).catch((error) => {
            // Don't poison the cache — a failed index build should be retried on
            // the next request rather than permanently rejected.
            cached.registrationIndexesV3 = null;
            throw error;
        });
    }
    await cached.registrationIndexesV3;

    return collection;
}

const ANNOUNCEMENTS_COLLECTION = 'ngi_announcements';

/**
 * Returns the announcements collection. Images are stored inline as a Buffer
 * field (`imageData`) rather than on disk — Vercel's filesystem is read-only
 * and ephemeral per-deploy, so anything an admin uploads at runtime must live
 * in the database to actually persist and be visible on every instance.
 */
export async function getAnnouncementsCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(ANNOUNCEMENTS_COLLECTION);

    if (!cached.announcementIndexesReady) {
        cached.announcementIndexesReady = Promise.all([
            collection.createIndex({ isActive: 1, createdAt: -1 }, { name: 'idx_active_created' }),
            collection.createIndex({ createdAt: -1 }, { name: 'idx_createdAt' })
        ]).catch((error) => {
            cached.announcementIndexesReady = null;
            throw error;
        });
    }
    await cached.announcementIndexesReady;

    return collection;
}

const EVENTS_COLLECTION = 'ngi_events';
const EVENT_IMAGES_COLLECTION = 'ngi_event_images';

/**
 * Events added from Admin → Events. Each event stores its text plus the ids of
 * its photos; the photo bytes live in the event-images collection (one document
 * per photo) so an event document stays small and photos can be uploaded one
 * request at a time, under Vercel's request-size limit.
 */
export async function getEventsCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(EVENTS_COLLECTION);

    if (!cached.eventIndexesReady) {
        cached.eventIndexesReady = Promise.all([
            collection.createIndex({ published: 1, date: -1 }, { name: 'idx_published_date' }),
            // A built-in event (copied from events-data.js) is stored at most once.
            collection.createIndex(
                { builtinId: 1 },
                { name: 'uniq_builtinId', unique: true, partialFilterExpression: { builtinId: { $type: 'string' } } }
            ),
        ]).catch((error) => {
            cached.eventIndexesReady = null;
            throw error;
        });
    }
    await cached.eventIndexesReady;

    return collection;
}

/** Photos for admin-added events (`data` is the image Buffer). */
export async function getEventImagesCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(EVENT_IMAGES_COLLECTION);

    if (!cached.eventImageIndexesReady) {
        cached.eventImageIndexesReady = collection
            .createIndex({ eventId: 1, createdAt: 1 }, { name: 'idx_event_created' })
            .catch((error) => {
                cached.eventImageIndexesReady = null;
                throw error;
            });
    }
    await cached.eventImageIndexesReady;

    return collection;
}

const TEAM_COLLECTION = 'ngi_team';
const TEAM_PHOTOS_COLLECTION = 'ngi_team_photos';

/** Team members managed in Admin → Team (`order` = position on the site). */
export async function getTeamCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(TEAM_COLLECTION);

    if (!cached.teamIndexesReady) {
        cached.teamIndexesReady = Promise.all([
            collection.createIndex({ order: 1 }, { name: 'idx_order' }),
            collection.createIndex(
                { builtinId: 1 },
                { name: 'uniq_builtinId', unique: true, partialFilterExpression: { builtinId: { $type: 'string' } } }
            ),
        ]).catch((error) => {
            cached.teamIndexesReady = null;
            throw error;
        });
    }
    await cached.teamIndexesReady;

    return collection;
}

/** Photos uploaded for team members (`data` is the image Buffer). */
export async function getTeamPhotosCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(TEAM_PHOTOS_COLLECTION);

    if (!cached.teamPhotoIndexesReady) {
        cached.teamPhotoIndexesReady = collection
            .createIndex({ memberId: 1, createdAt: 1 }, { name: 'idx_member_created' })
            .catch((error) => {
                cached.teamPhotoIndexesReady = null;
                throw error;
            });
    }
    await cached.teamPhotoIndexesReady;

    return collection;
}

const TEAM_PORTFOLIOS_COLLECTION = 'ngi_team_portfolios';
const TEAM_PORTFOLIO_PARTS_COLLECTION = 'ngi_team_portfolio_parts';

/**
 * Portfolio HTML files uploaded for team members. A file can be larger than one
 * request (Vercel allows 4.5MB) and than one MongoDB document (16MB), so it is
 * uploaded and stored in numbered parts: one document here per file
 * ({ name, size, parts, complete, memberId }) and one per part in the parts collection.
 */
export async function getTeamPortfoliosCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(TEAM_PORTFOLIOS_COLLECTION);
    if (!cached.teamPortfolioIndexesReady) {
        cached.teamPortfolioIndexesReady = collection
            .createIndex({ memberId: 1, createdAt: 1 }, { name: 'idx_member_created' })
            .catch((error) => {
                cached.teamPortfolioIndexesReady = null;
                throw error;
            });
    }
    await cached.teamPortfolioIndexesReady;
    return collection;
}

/** Parts of uploaded portfolio files ({ fileId, n, data }). */
export async function getTeamPortfolioPartsCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(TEAM_PORTFOLIO_PARTS_COLLECTION);
    if (!cached.teamPortfolioPartIndexesReady) {
        cached.teamPortfolioPartIndexesReady = collection
            .createIndex({ fileId: 1, n: 1 }, { name: 'uniq_file_part', unique: true })
            .catch((error) => {
                cached.teamPortfolioPartIndexesReady = null;
                throw error;
            });
    }
    await cached.teamPortfolioPartIndexesReady;
    return collection;
}

const SETTINGS_COLLECTION = 'ngi_settings';

/** Small site-wide settings documents, keyed by _id (e.g. 'events-builtins'). */
export async function getSettingsCollection() {
    const client = await getClientPromise();
    return client.db(DB_NAME).collection(SETTINGS_COLLECTION);
}

const CATALOG_PROGRAMS_COLLECTION = 'ngi_catalog_programs';
const CATALOG_COURSES_COLLECTION = 'ngi_catalog_courses';
const CATALOG_IMAGES_COLLECTION = 'ngi_catalog_images';

// One helper for the two catalogue collections: both are looked up by `key`
// (programmes reference courses by key) and listed by `order`.
async function catalogCollection(name, cacheKey) {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(name);
    if (!cached[cacheKey]) {
        cached[cacheKey] = Promise.all([
            collection.createIndex({ key: 1 }, { name: 'uniq_key', unique: true }),
            collection.createIndex({ order: 1 }, { name: 'idx_order' }),
        ]).catch((error) => {
            cached[cacheKey] = null;
            throw error;
        });
    }
    await cached[cacheKey];
    return collection;
}

/** Programmes managed in Admin → Programs & Courses (see lib/catalog-schema.js). */
export const getCatalogProgramsCollection = () => catalogCollection(CATALOG_PROGRAMS_COLLECTION, 'catalogProgramIndexesReady');

/** Courses (syllabus + "Courses We Offer" card) managed in the same module. */
export const getCatalogCoursesCollection = () => catalogCollection(CATALOG_COURSES_COLLECTION, 'catalogCourseIndexesReady');

/** Banners, logos and roadmap images uploaded for the catalogue (`data` is the Buffer). */
export async function getCatalogImagesCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(CATALOG_IMAGES_COLLECTION);
    if (!cached.catalogImageIndexesReady) {
        cached.catalogImageIndexesReady = collection
            .createIndex({ attached: 1, createdAt: 1 }, { name: 'idx_attached_created' })
            .catch((error) => {
                cached.catalogImageIndexesReady = null;
                throw error;
            });
    }
    await cached.catalogImageIndexesReady;
    return collection;
}

const SELECTION_PROCESSES_COLLECTION = 'ngi_selection_processes';

/**
 * Selection processes shown in "Selection Process" (Admin → Website). One
 * document per process, its stages embedded in order. Looked up by `key` and
 * listed by `order`, like the catalogue — so it shares that index helper.
 */
export const getSelectionProcessesCollection = () => catalogCollection(SELECTION_PROCESSES_COLLECTION, 'selectionProcessIndexesReady');

const PROCESS_REGISTRATIONS_COLLECTION = 'ngi_process_registrations';

/**
 * Students' registrations for a selection process (the form built in Admin →
 * Website → Selection Process). One document per registration:
 *   { registrationId, processId, processKey, processName, answers: { fieldId: value },
 *     uniqueKeys: ['<processId>|<fieldId>|<value>', …], createdAt }
 * `uniqueKeys` carries the "one registration per value" fields (roll number,
 * email…); the unique index makes a second registration with the same value
 * fail even when two arrive at the same moment.
 */
export async function getProcessRegistrationsCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(PROCESS_REGISTRATIONS_COLLECTION);
    if (!cached.processRegistrationIndexesReady) {
        cached.processRegistrationIndexesReady = Promise.all([
            collection.createIndex({ processId: 1, createdAt: -1 }, { name: 'idx_process_created' }),
            collection.createIndex({ registrationId: 1 }, { name: 'uniq_registrationId', unique: true }),
            collection.createIndex(
                { uniqueKeys: 1 },
                { name: 'uniq_uniqueKeys', unique: true, partialFilterExpression: { uniqueKeys: { $type: 'string' } } }
            ),
        ]).catch((error) => {
            cached.processRegistrationIndexesReady = null;
            throw error;
        });
    }
    await cached.processRegistrationIndexesReady;
    return collection;
}

const ELIGIBILITY_LISTS_COLLECTION = 'ngi_eligibility_lists';
const ELIGIBILITY_ROWS_COLLECTION = 'ngi_eligibility_rows';

/**
 * An eligibility list uploaded for a selection process (Excel / CSV):
 *   { fileName, columns: ['USN', 'Name', …], usnColumn, rows, duplicates, missingUsn,
 *     preview: [first rows], createdAt }
 * Its candidates live in ngi_eligibility_rows. A list is used by a process
 * through registration.eligibility.listId; lists no process or draft uses are
 * swept a day after upload (lib/eligibility-store.js).
 */
export async function getEligibilityListsCollection() {
    const client = await getClientPromise();
    return client.db(DB_NAME).collection(ELIGIBILITY_LISTS_COLLECTION);
}

/**
 * One candidate of an eligibility list: { listId, usn (normalised), data: { header: value }, i }.
 * Looked up by (listId, usn) when a student types their USN.
 */
export async function getEligibilityRowsCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(ELIGIBILITY_ROWS_COLLECTION);
    if (!cached.eligibilityRowIndexesReady) {
        cached.eligibilityRowIndexesReady = Promise.all([
            collection.createIndex({ listId: 1, usn: 1 }, { name: 'idx_list_usn' }),
            collection.createIndex({ listId: 1, i: 1 }, { name: 'idx_list_order' }),
        ]).catch((error) => {
            cached.eligibilityRowIndexesReady = null;
            throw error;
        });
    }
    await cached.eligibilityRowIndexesReady;
    return collection;
}

const REGISTRATION_FILES_COLLECTION = 'ngi_registration_files';
const SITE_FILES_COLLECTION = 'ngi_site_files';

/**
 * Documents an admin attaches to a selection process (a partner agreement,
 * a brochure PDF…) so students can download the original:
 *   { name, contentType, size, data (Buffer), attached, createdAt }
 * Its pages are also stored as pictures in ngi_catalog_images (that is what the
 * website's book viewer shows). Never attached → swept after a day.
 */
export async function getSiteFilesCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(SITE_FILES_COLLECTION);
    if (!cached.siteFileIndexesReady) {
        cached.siteFileIndexesReady = collection.createIndex({ attached: 1, createdAt: 1 }, { name: 'idx_attached_created' })
            .catch((error) => {
                cached.siteFileIndexesReady = null;
                throw error;
            });
    }
    await cached.siteFileIndexesReady;
    return collection;
}

/**
 * Files students upload with a registration (resume, ID card…):
 *   { processId, fieldId, name, contentType, size, data (Buffer),
 *     registrationId | null, attached, createdAt }
 * Uploaded when the student picks the file, attached when the registration is
 * saved; files never attached are swept after a day (lib/registration-files.js).
 */
export async function getRegistrationFilesCollection() {
    const client = await getClientPromise();
    const collection = client.db(DB_NAME).collection(REGISTRATION_FILES_COLLECTION);
    if (!cached.registrationFileIndexesReady) {
        cached.registrationFileIndexesReady = Promise.all([
            collection.createIndex({ processId: 1 }, { name: 'idx_process' }),
            collection.createIndex({ attached: 1, createdAt: 1 }, { name: 'idx_attached_created' }),
            collection.createIndex({ registrationId: 1 }, { name: 'idx_registration', sparse: true }),
        ]).catch((error) => {
            cached.registrationFileIndexesReady = null;
            throw error;
        });
    }
    await cached.registrationFileIndexesReady;
    return collection;
}

export {
    REGISTRATION_FILES_COLLECTION, SITE_FILES_COLLECTION,
    ELIGIBILITY_LISTS_COLLECTION, ELIGIBILITY_ROWS_COLLECTION,
    SELECTION_PROCESSES_COLLECTION, PROCESS_REGISTRATIONS_COLLECTION,
    DB_NAME, COLLECTION_NAME, ANNOUNCEMENTS_COLLECTION,
    EVENTS_COLLECTION, EVENT_IMAGES_COLLECTION, SETTINGS_COLLECTION,
    TEAM_COLLECTION, TEAM_PHOTOS_COLLECTION, TEAM_PORTFOLIOS_COLLECTION, TEAM_PORTFOLIO_PARTS_COLLECTION,
    CATALOG_PROGRAMS_COLLECTION, CATALOG_COURSES_COLLECTION, CATALOG_IMAGES_COLLECTION,
};
