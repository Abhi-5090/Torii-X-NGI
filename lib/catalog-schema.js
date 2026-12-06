// Shared rules for the programme & course catalogue (Admin → Programs & Courses).
//
// Pure — imported by the admin form (client), the admin API (server) and the
// public page (server), so the limits, the accent palette and the module-sheet
// parser can never drift apart (§8.7: keep shared logic free of DB access).
//
// The catalogue has two kinds of record:
//
//   PROGRAM — a card in "Programs We Offer" and the syllabus modal it opens.
//     { key, name, year, eligibilityNote, tagline, description, badge, accent,
//       icon, banner, status, visible, registrationKey, whatWeOffer, courseKeys,
//       order }
//
//   COURSE — one syllabus (overview, outcomes, roadmap, modules) plus its card in
//     "Courses We Offer".
//     { key, title, level, prerequisites, overview, outcomes, journey, modules,
//       contest?, card: { show, title, categoryLabel, programKey, programLabel,
//       yearLabel, description, highlights, tags, icon, accent, featured },
//       order }
//
// Programs reference courses by `key`, so a course shared by two programmes
// (Problem Solving & DSA under AI Ready and SkillUp Coder) is edited once.

// ── Accent palette ───────────────────────────────────────────────────────────
// Every colour is a theme token (§8.4). `sunset` and `coral` share a colour and
// tint and differ only in the icon gradient — both already exist on the site.
export const ACCENTS = {
    coral: {
        label: 'Coral',
        color: 'var(--ngi-primary)',
        gradient: 'var(--ngi-gradient-primary)',
        bg: 'var(--ngi-bg-coral-tint)',
    },
    sunset: {
        label: 'Sunset',
        color: 'var(--ngi-primary)',
        gradient: 'linear-gradient(135deg, var(--ngi-secondary) 0%, var(--ngi-primary) 100%)',
        bg: 'var(--ngi-bg-coral-tint)',
    },
    orange: {
        label: 'Orange',
        color: 'var(--ngi-secondary)',
        gradient: 'linear-gradient(135deg, var(--ngi-tertiary) 0%, var(--ngi-secondary) 100%)',
        bg: 'var(--ngi-bg-warm-tint)',
    },
    // NGI's AI Ready course cards: coral, on the warm off-white tint.
    ember: {
        label: 'Ember',
        color: 'var(--ngi-primary)',
        gradient: 'var(--ngi-gradient-primary)',
        bg: 'var(--ngi-bg-warm-offwhite)',
    },
    amber: {
        label: 'Amber',
        color: 'var(--ngi-tertiary)',
        gradient: 'linear-gradient(135deg, var(--ngi-secondary) 0%, var(--ngi-tertiary) 100%)',
        bg: 'var(--ngi-bg-warm-offwhite)',
    },
};
export const ACCENT_KEYS = Object.keys(ACCENTS);
export const accentOf = (key) => ACCENTS[key] || ACCENTS.coral;

// ── Programme status ─────────────────────────────────────────────────────────
// What the card says about registration. This is also what OPENS THE FORM: a
// programme linked to a registration intake (`registrationKey`) and set to
// `open` (and visible) is what /api/register accepts — see lib/catalog-store.js
// getIntakeStatusMap(). One switch, so the card and the form can never disagree
// (CLAUDE.md §8.1).
export const PROGRAM_STATUSES = [
    { key: 'open', label: 'Registrations Open', hint: 'Green badge + Register Now. Opens the registration form for the linked intake.' },
    { key: 'closed', label: 'Registrations Closed', hint: 'Red badge + a disabled Register Now. The syllabus stays readable.' },
    { key: 'syllabus', label: 'Syllabus Only', hint: 'No registration badge — just Explore Syllabus.' },
    { key: 'coming-soon', label: 'Coming Soon', hint: 'Frosted Coming Soon button; no badge, year or syllabus.' },
];
export const PROGRAM_STATUS_KEYS = PROGRAM_STATUSES.map((s) => s.key);

// ── Images ──────────────────────────────────────────────────────────────────
// A picture is { src, imageId? }: either a file shipped with the site or one
// uploaded in the admin (bytes in MongoDB, served from /api/catalog/image/<id>).
export const IMAGE_PREFIX = '/api/catalog/image/';
export const STATIC_IMAGE_PREFIXES = ['/assets/images/ngi/'];
export const isUploadedImage = (src) => typeof src === 'string' && /^\/api\/catalog\/image\/[a-f0-9]{24}$/.test(src);
export const isStaticImage = (src) => typeof src === 'string' && !src.includes('..') && STATIC_IMAGE_PREFIXES.some((p) => src.startsWith(p));
export const isCatalogImage = (src) => isUploadedImage(src) || isStaticImage(src);

// An icon is { type: 'builtin', key } (one of the line icons in
// components/ngi/catalog-icons.jsx) or { type: 'image', src }.
export const isIconValue = (icon, builtinKeys) => Boolean(
    icon && (
        (icon.type === 'builtin' && builtinKeys.includes(icon.key))
        || (icon.type === 'image' && isCatalogImage(icon.src))
    )
);

// ── Limits ──────────────────────────────────────────────────────────────────
export const PROGRAM_LIMITS = {
    name: { min: 2, max: 60 },
    year: { min: 0, max: 40 },
    eligibilityNote: { min: 0, max: 40 },
    tagline: { min: 0, max: 90 },
    description: { min: 10, max: 420 },
    badge: { min: 0, max: 40 },
    courses: { max: 12 },
};

export const COURSE_LIMITS = {
    title: { min: 3, max: 90 },
    level: { min: 0, max: 40 },
    prerequisites: { min: 0, max: 160 },
    overview: { min: 10, max: 700 },
    outcomes: { max: 12 },
    outcome: { min: 3, max: 220 },
    journey: { max: 12 },
    journeyLabel: { min: 2, max: 60 },
    journeyCaption: { min: 0, max: 60 },
    journeyTags: { max: 6 },
    journeyTag: { min: 2, max: 60 },
    modules: { max: 40 },
    moduleTitle: { min: 2, max: 120 },
    moduleTag: { min: 0, max: 30 },
    topics: { max: 40 },
    topic: { min: 1, max: 200 },
    // The card in "Courses We Offer".
    cardTitle: { min: 0, max: 90 },
    categoryLabel: { min: 2, max: 30 },
    programLabel: { min: 0, max: 60 },
    yearLabel: { min: 0, max: 40 },
    cardDescription: { min: 10, max: 320 },
    highlights: { max: 4 },
    highlight: { min: 3, max: 120 },
    tags: { max: 8 },
    tag: { min: 2, max: 40 },
};

// ── Small helpers ───────────────────────────────────────────────────────────
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
export const clean = (v) => str(v).replace(/\s+/g, ' ').trim();
const cleanList = (v) => (Array.isArray(v) ? v : []).map(clean).filter(Boolean);
const uniqueList = (v) => {
    const seen = new Set();
    return cleanList(v).filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
};

/** "AI Engineer (2026)" -> "ai-engineer-2026". */
export function slugify(raw) {
    return clean(raw).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';
}

function lengthError(label, value, { min, max }, required = true) {
    if (!value) return required && min > 0 ? `Please enter the ${label}.` : null;
    if (value.length < min) return `The ${label} is too short (at least ${min} characters).`;
    if (value.length > max) return `The ${label} is too long (at most ${max} characters).`;
    return null;
}

function listError(label, items, max, each) {
    if (items.length > max) return `Please keep it to at most ${max} ${label}.`;
    const bad = items.findIndex((t) => t.length < each.min || t.length > each.max);
    if (bad >= 0) return `${label[0].toUpperCase()}${label.slice(1, -1)} ${bad + 1} should be ${each.min}–${each.max} characters.`;
    return null;
}

const asImage = (raw) => (raw && typeof raw === 'object' ? { src: clean(raw.src), ...(raw.imageId ? { imageId: clean(raw.imageId) } : {}) } : null);
const asIcon = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.type === 'builtin') return { type: 'builtin', key: clean(raw.key) };
    if (raw.type === 'image') return { type: 'image', src: clean(raw.src), ...(raw.imageId ? { imageId: clean(raw.imageId) } : {}) };
    return null;
};

// ── Programme ───────────────────────────────────────────────────────────────
/**
 * Validate a programme. `ctx`:
 *   iconKeys          built-in icon keys (from catalog-icons.jsx)
 *   registrationKeys  intake keys from lib/registration-schema.js
 *   courseKeys        every course key that exists
 * Returns { ok, value, errors } (errors keyed by field).
 */
export function validateProgram(raw = {}, ctx = {}) {
    const L = PROGRAM_LIMITS;
    const errors = {};
    const iconKeys = ctx.iconKeys || [];
    const registrationKeys = ctx.registrationKeys || [];
    const knownCourses = new Set(ctx.courseKeys || []);

    const name = clean(raw.name);
    const year = clean(raw.year);
    const eligibilityNote = clean(raw.eligibilityNote);
    const tagline = clean(raw.tagline);
    const description = clean(raw.description);
    const badge = clean(raw.badge);
    const accent = ACCENT_KEYS.includes(raw.accent) ? raw.accent : '';
    const status = PROGRAM_STATUS_KEYS.includes(raw.status) ? raw.status : '';
    const registrationKey = clean(raw.registrationKey);
    const courseKeys = [...new Set((Array.isArray(raw.courseKeys) ? raw.courseKeys : []).map(clean).filter(Boolean))];
    const banner = asImage(raw.banner);
    const icon = asIcon(raw.icon);

    for (const [field, label, value] of [
        ['name', 'programme name', name], ['year', 'year label', year], ['eligibilityNote', 'eligibility note', eligibilityNote],
        ['tagline', 'tagline', tagline], ['description', 'description', description], ['badge', 'track badge', badge],
    ]) {
        const e = lengthError(label, value, L[field]);
        if (e) errors[field] = e;
    }
    if (!accent) errors.accent = 'Please choose a colour.';
    if (!status) errors.status = 'Please choose the registration status.';
    if (registrationKey && !registrationKeys.includes(registrationKey)) errors.registrationKey = 'Please choose a registration intake from the list.';
    if (status === 'open' && !registrationKey) {
        errors.registrationKey = 'Registrations Open needs a registration intake, so the Register button has a form to open.';
    }
    if (!banner || !isCatalogImage(banner.src)) errors.banner = 'Please add the banner image.';
    if (!isIconValue(icon, iconKeys)) errors.icon = 'Please choose an icon or upload a logo.';

    if (courseKeys.length > L.courses.max) errors.courseKeys = `A programme can hold at most ${L.courses.max} courses.`;
    else if (courseKeys.some((k) => !knownCourses.has(k))) errors.courseKeys = 'One of the chosen courses no longer exists. Please re-pick the courses.';
    else if (!courseKeys.length && status !== 'coming-soon') {
        errors.courseKeys = 'Add at least one course — the card’s Explore Syllabus button opens them. (A Coming Soon programme can have none.)';
    }

    const ok = Object.keys(errors).length === 0;
    return {
        ok,
        errors,
        value: ok ? {
            name, year, eligibilityNote, tagline, description, badge, accent, status,
            registrationKey, courseKeys, banner, icon,
            visible: raw.visible !== false,
            whatWeOffer: raw.whatWeOffer === true,
        } : null,
    };
}

// ── Course ──────────────────────────────────────────────────────────────────
/**
 * Validate a course. `ctx`: { iconKeys, programKeys }.
 * Returns { ok, value, errors }. Error keys: overview fields by name, then
 * `outcomes`, `journey`, `modules`, and `card.<field>` for the card.
 */
export function validateCourse(raw = {}, ctx = {}) {
    const L = COURSE_LIMITS;
    const errors = {};
    const iconKeys = ctx.iconKeys || [];
    const programKeys = ctx.programKeys || [];

    const title = clean(raw.title);
    const level = clean(raw.level);
    const prerequisites = clean(raw.prerequisites);
    const overview = clean(raw.overview);
    const outcomes = cleanList(raw.outcomes);

    for (const [field, label, value] of [
        ['title', 'course title', title], ['level', 'level', level],
        ['prerequisites', 'prerequisites', prerequisites], ['overview', 'overview', overview],
    ]) {
        const e = lengthError(label, value, L[field]);
        if (e) errors[field] = e;
    }
    const oErr = listError('outcomes', outcomes, L.outcomes.max, L.outcome);
    if (oErr) errors.outcomes = oErr;

    // Roadmap — "The Path to Placement-Ready".
    const journey = (Array.isArray(raw.journey) ? raw.journey : []).map((n) => ({
        image: asImage(n?.image),
        label: clean(n?.label),
        caption: clean(n?.caption),
        tags: uniqueList(n?.tags),
        fit: n?.fit === 'contain' ? 'contain' : 'cover',
        destination: n?.destination === true,
    }));
    if (journey.length > L.journey.max) {
        errors.journey = `The roadmap can have at most ${L.journey.max} milestones.`;
    } else {
        const bad = journey.findIndex((n) => !n.image || !isCatalogImage(n.image.src)
            || lengthError('x', n.label, L.journeyLabel) || lengthError('x', n.caption, L.journeyCaption)
            || n.tags.length > L.journeyTags.max || n.tags.some((t) => t.length < L.journeyTag.min || t.length > L.journeyTag.max));
        if (bad >= 0) {
            const n = journey[bad];
            errors.journey = !n.image || !isCatalogImage(n.image.src)
                ? `Milestone ${bad + 1} needs its logo.`
                : `Milestone ${bad + 1}: title ${L.journeyLabel.min}–${L.journeyLabel.max} characters, up to ${L.journeyTags.max} tags of ${L.journeyTag.min}–${L.journeyTag.max} characters.`;
        }
    }

    // Modules — numbers ("Module 1", "Module 2", …) are added on display.
    const modules = (Array.isArray(raw.modules) ? raw.modules : []).map((m) => ({
        title: clean(m?.title),
        duration: clean(m?.duration),
        topics: cleanList(m?.topics),
    }));
    if (modules.length > L.modules.max) {
        errors.modules = `At most ${L.modules.max} modules.`;
    } else {
        const bad = modules.findIndex((m) => lengthError('x', m.title, L.moduleTitle) || m.duration.length > L.moduleTag.max
            || m.topics.length > L.topics.max || m.topics.some((t) => t.length > L.topic.max));
        if (bad >= 0) errors.modules = `Module ${bad + 1}: a name of ${L.moduleTitle.min}–${L.moduleTitle.max} characters and at most ${L.topics.max} topics.`;
    }

    // Card — "Courses We Offer".
    const c = raw.card || {};
    const card = {
        show: c.show === true,
        // Optional: the card's own title when it should read shorter than the
        // syllabus title. Empty = use the course title.
        title: clean(c.title),
        categoryLabel: clean(c.categoryLabel),
        programKey: clean(c.programKey),
        programLabel: clean(c.programLabel),
        yearLabel: clean(c.yearLabel),
        description: clean(c.description),
        highlights: cleanList(c.highlights),
        tags: uniqueList(c.tags),
        icon: asIcon(c.icon),
        accent: ACCENT_KEYS.includes(c.accent) ? c.accent : '',
        featured: c.featured === true,
    };
    const cardErr = (field, msg) => { if (msg) errors[`card.${field}`] = msg; };
    cardErr('title', lengthError('card title', card.title, L.cardTitle));
    cardErr('categoryLabel', lengthError('category label', card.categoryLabel, L.categoryLabel));
    cardErr('programLabel', lengthError('programme label', card.programLabel, L.programLabel));
    cardErr('yearLabel', lengthError('year label', card.yearLabel, L.yearLabel));
    cardErr('description', lengthError('card description', card.description, L.cardDescription));
    cardErr('highlights', listError('highlights', card.highlights, L.highlights.max, L.highlight));
    cardErr('tags', listError('keywords', card.tags, L.tags.max, L.tag));
    if (card.programKey && !programKeys.includes(card.programKey)) cardErr('programKey', 'Please choose a programme from the list.');
    if (!isIconValue(card.icon, iconKeys)) cardErr('icon', 'Please choose an icon or upload a logo.');
    if (!card.accent) cardErr('accent', 'Please choose a colour.');

    const ok = Object.keys(errors).length === 0;
    return {
        ok,
        errors,
        value: ok ? { title, level, prerequisites, overview, outcomes, journey, modules, card } : null,
    };
}

// ── Modules sheet ───────────────────────────────────────────────────────────
// The "Modules" sheet of the course template, one row per topic:
//
//   Module No | Module Name | Tag (optional) | Topic
//
// Module No / Module Name may be left blank on the rows after a module's first
// one (as when cells are merged in Excel) — those topics join the module above.
// A module with no topics is a row with a name and an empty Topic.
// Returns { modules, warnings }.
export const MODULE_SHEET_COLUMNS = ['Module No', 'Module Name', 'Tag (optional)', 'Topic'];

const headerKey = (h) => clean(h).toLowerCase().replace(/[^a-z]/g, '');

export function parseModuleRows(rows) {
    const warnings = [];
    const list = (Array.isArray(rows) ? rows : []).map((r) => (Array.isArray(r) ? r.map(clean) : []));
    // Find the header row (case-insensitive, by name — never by position alone).
    let start = 0;
    let col = { no: 0, name: 1, tag: 2, topic: 3 };
    const headerAt = list.findIndex((r) => r.some((c) => headerKey(c) === 'modulename') && r.some((c) => headerKey(c) === 'topic'));
    if (headerAt >= 0) {
        const h = list[headerAt].map(headerKey);
        col = {
            no: h.findIndex((x) => x === 'moduleno' || x === 'modulenumber' || x === 'no'),
            name: h.indexOf('modulename'),
            tag: h.findIndex((x) => x.startsWith('tag') || x === 'duration'),
            topic: h.indexOf('topic'),
        };
        start = headerAt + 1;
    } else if (list[0] && list[0].length < 2) {
        // A single column can't tell modules from topics.
        return { modules: [], warnings: ['The rows need at least a Module Name and a Topic column.'] };
    } else if (list[0] && list[0].length === 2) {
        col = { no: -1, name: 0, tag: -1, topic: 1 };
    }

    const modules = [];
    let current = null;
    let lastNo = '';
    for (let i = start; i < list.length; i++) {
        const r = list[i];
        const no = col.no >= 0 ? r[col.no] || '' : '';
        const name = r[col.name] || '';
        const tag = col.tag >= 0 ? r[col.tag] || '' : '';
        const topic = r[col.topic] || '';
        if (!no && !name && !topic) continue;
        const startsNew = (name && (!current || name !== current.title)) || (no && no !== lastNo);
        if (startsNew) {
            if (!name) { warnings.push(`Row ${i + 1}: a new Module No without a Module Name — skipped.`); continue; }
            current = { title: name, duration: tag, topics: [] };
            modules.push(current);
            lastNo = no;
        } else if (!current) {
            warnings.push(`Row ${i + 1}: a topic before any module — skipped.`);
            continue;
        }
        if (tag && !current.duration) current.duration = tag;
        if (topic) current.topics.push(topic);
    }
    return { modules, warnings };
}

/** Rows copied from Excel / Google Sheets arrive tab-separated. */
export function parsePastedRows(text) {
    return str(text).replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t'));
}

/** Module rows for the template (one row per topic). */
export function modulesToRows(modules = []) {
    const rows = [];
    modules.forEach((m, i) => {
        const topics = m.topics?.length ? m.topics : [''];
        topics.forEach((t, j) => rows.push([j === 0 ? i + 1 : '', j === 0 ? m.title : '', j === 0 ? m.duration || '' : '', t]));
    });
    return rows;
}
