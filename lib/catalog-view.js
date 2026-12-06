// The programme & course catalogue as the website sees it.
//
// Pure (no database, no JSX) — used by the public page on the server, the
// admin API and the registration endpoints. Three jobs:
//
//   1. builtInCatalog() — the catalogue written in code (programs-data.js and
//      courses-data.js), in the same shape the database stores. Admin → Programs
//      & Courses copies it into MongoDB once; it is also the fallback when the
//      database is unreachable, so the site never loses its programmes.
//   2. mergeCatalog() — database records win; any built-in record the database
//      does not own yet is added (same rule as Events and Team).
//   3. toSiteCatalog() — converts records into the exact objects programs.jsx,
//      courses.jsx and program-detail-modal.jsx were written against, so those
//      components render the same markup they always did. Module numbers
//      ("Module 1"), module/topic counts and "N Modules" are derived here, never
//      stored — a reordered or re-imported syllabus can't leave a stale number.

import programsData, { UNLISTED_COURSES } from '../components/ngi/programs-data';
import courseCards from '../components/ngi/courses-data';
import { REGISTRATION_PROGRAMS } from './registration-schema';
import { accentOf } from './catalog-schema';

const REGISTRATION_KEYS = REGISTRATION_PROGRAMS.map((p) => p.key);

// The programme header icons that were hard-coded per programme id.
const PROGRAM_ICON_KEYS = { bamboo: 'terminal', skillup: 'brackets', aiready: 'chip', owlcoder: 'braces', mooncoder: 'binary' };
const ACCENT_BY_THEME = {
    'var(--ngi-primary)': 'coral',
    'var(--ngi-secondary)': 'orange',
    'var(--ngi-tertiary)': 'amber',
};

const statusOf = (p) => (p.comingSoon ? 'coming-soon' : p.registrationsOpen ? 'open' : p.registrationsClosed ? 'closed' : 'syllabus');

function builtInCourse(c, order, card, fallbackProgram) {
    return {
        key: c.id,
        title: c.title,
        level: c.level || '',
        prerequisites: c.prerequisites || '',
        overview: c.overview || '',
        outcomes: c.outcomes || [],
        journey: (c.journey || []).map((n) => ({
            image: { src: n.image },
            label: n.label,
            caption: n.caption || '',
            tags: n.tags || [],
            fit: n.fit === 'contain' ? 'contain' : 'cover',
            destination: Boolean(n.destination),
        })),
        modules: (c.modules || []).map((m) => ({ title: m.title, duration: m.duration || '', topics: m.topics || [] })),
        // Moon Coder's weekly contest timeline. Not editable in the admin (its
        // shape is a fixed timetable), but carried through untouched.
        ...(c.contest ? { contest: c.contest } : {}),
        card: card ? {
            show: card.show === true,
            title: card.title || '',
            categoryLabel: card.categoryLabel,
            programKey: card.programKey || '',
            programLabel: card.programLabel || '',
            yearLabel: card.yearLabel || '',
            description: card.description,
            highlights: card.highlights || [],
            tags: card.tags || [],
            icon: { type: 'builtin', key: card.icon },
            accent: card.accent,
            featured: card.featured === true,
        } : {
            show: false,
            title: '',
            categoryLabel: 'Course',
            programKey: fallbackProgram?.id || '',
            programLabel: fallbackProgram?.name || '',
            yearLabel: fallbackProgram?.year || '',
            description: c.overview || c.title,
            highlights: [],
            tags: [],
            icon: { type: 'builtin', key: 'code' },
            accent: 'coral',
            featured: false,
        },
        order,
    };
}

/** The catalogue as written in code, in the stored shape. */
export function builtInCatalog() {
    const programs = programsData.map((p, i) => ({
        key: p.id,
        name: p.name,
        year: p.year || '',
        eligibilityNote: p.eligibilityNote || '',
        tagline: p.tagline || '',
        description: p.description || '',
        badge: p.badge || '',
        accent: ACCENT_BY_THEME[p.themeColor] || 'coral',
        icon: { type: 'builtin', key: PROGRAM_ICON_KEYS[p.id] || 'code' },
        banner: { src: p.banner },
        status: statusOf(p),
        // A programme written with `visible: false` (NGI's Owl Coder and Moon
        // Coder) is copied into the admin switched off rather than left out.
        visible: p.visible !== false,
        registrationKey: p.registrationKey || (REGISTRATION_KEYS.includes(p.id) ? p.id : ''),
        whatWeOffer: Boolean(p.whatWeOffer),
        courseKeys: (p.courses || []).map((c) => c.id),
        order: i,
    }));

    // Every syllabus once: the ones inside programmes, then the unlisted ones.
    const seen = new Map();
    programsData.forEach((p) => (p.courses || []).forEach((c) => { if (!seen.has(c.id)) seen.set(c.id, { c, program: p }); }));
    UNLISTED_COURSES.forEach((c) => { if (!seen.has(c.id)) seen.set(c.id, { c, program: null }); });

    const cardOrder = new Map(courseCards.map((card, i) => [card.courseKey, i]));
    const courses = [...seen.values()].map(({ c, program }, i) => {
        const card = courseCards.find((x) => x.courseKey === c.id) || null;
        return builtInCourse(c, cardOrder.has(c.id) ? cardOrder.get(c.id) : 100 + i, card, program);
    });

    return { programs, courses };
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/**
 * Database records plus any built-in record the database does not own yet.
 * `seeded` lists the built-in keys ever copied into the database: one deleted
 * in the admin stays deleted instead of reappearing from the code.
 */
export function mergeCatalog(db, builtIn = builtInCatalog()) {
    const merge = (fromDb = [], fromCode = [], seeded = []) => {
        const owned = new Set([...seeded, ...fromDb.map((r) => r.key)]);
        return [...fromDb, ...fromCode.filter((r) => !owned.has(r.key))].sort(byOrder);
    };
    return {
        programs: merge(db?.programs, builtIn.programs, db?.seededPrograms),
        courses: merge(db?.courses, builtIn.courses, db?.seededCourses),
    };
}

// ── Site shapes ─────────────────────────────────────────────────────────────

/** A course as program-detail-modal.jsx reads it. */
export function toSiteCourse(c) {
    return {
        id: c.key,
        title: c.title,
        level: c.level || '',
        prerequisites: c.prerequisites || '',
        overview: c.overview || '',
        outcomes: c.outcomes || [],
        modules: (c.modules || []).map((m, i) => ({
            moduleNumber: `Module ${i + 1}`,
            title: m.title,
            ...(m.duration ? { duration: m.duration } : {}),
            topics: m.topics || [],
        })),
        journey: (c.journey || []).map((n) => ({
            image: n.image?.src,
            label: n.label,
            caption: n.caption || '',
            tags: n.tags || [],
            ...(n.fit === 'contain' ? { fit: 'contain' } : {}),
            ...(n.destination ? { destination: true } : {}),
        })),
        ...(c.contest ? { contest: c.contest } : {}),
    };
}

/** A programme as programs.jsx and program-detail-modal.jsx read it. */
export function toSiteProgram(p, courseByKey) {
    const accent = accentOf(p.accent);
    return {
        id: p.key,
        name: p.name,
        year: p.year || '',
        eligibilityNote: p.eligibilityNote || '',
        banner: p.banner?.src || '',
        tagline: p.tagline || '',
        description: p.description || '',
        badge: p.badge || '',
        themeColor: accent.color,
        accentBg: accent.bg,
        headerIcon: p.icon,
        comingSoon: p.status === 'coming-soon',
        registrationsOpen: p.status === 'open',
        registrationsClosed: p.status === 'closed',
        registrationKey: p.registrationKey || '',
        whatWeOffer: Boolean(p.whatWeOffer),
        visible: p.visible !== false,
        courses: (p.courseKeys || []).map((k) => courseByKey.get(k)).filter(Boolean).map(toSiteCourse),
    };
}

const modulesLabel = (n) => (n ? `${n} Module${n === 1 ? '' : 's'}` : 'Syllabus coming soon');

/** A "Courses We Offer" card as courses.jsx reads it. */
export function toSiteCourseCard(c) {
    const accent = accentOf(c.card?.accent);
    return {
        id: c.key,
        programId: c.card?.programKey || '',
        title: c.card?.title || c.title,
        categoryLabel: c.card?.categoryLabel || '',
        programName: c.card?.programLabel || '',
        programYear: c.card?.yearLabel || '',
        modulesCount: modulesLabel((c.modules || []).length),
        accentColor: accent.color,
        accentGradient: accent.gradient,
        accentBg: accent.bg,
        icon: c.card?.icon || { type: 'builtin', key: 'code' },
        description: c.card?.description || '',
        highlights: c.card?.highlights || [],
        tags: c.card?.tags || [],
        featured: Boolean(c.card?.featured),
    };
}

/**
 * Registration intake status from the catalogue: { [registrationKey]: { open,
 * intakeClosed } }. An intake is open only when a VISIBLE programme linked to it
 * says Registrations Open. Intakes no programme links to are absent, and keep
 * the value written in lib/registration-schema.js.
 */
export function intakeStatusFrom(programs = []) {
    const map = {};
    for (const p of programs) {
        if (!p.registrationKey) continue;
        const prev = map[p.registrationKey] || { open: false, intakeClosed: false };
        map[p.registrationKey] = {
            open: prev.open || (p.status === 'open' && p.visible !== false),
            intakeClosed: prev.intakeClosed || p.status === 'closed',
        };
    }
    for (const k of Object.keys(map)) if (map[k].open) map[k].intakeClosed = false;
    return map;
}

/** Everything the public page needs, from merged catalogue records. */
export function toSiteCatalog({ programs = [], courses = [] }) {
    const courseByKey = new Map(courses.map((c) => [c.key, c]));
    return {
        programs: programs.map((p) => toSiteProgram(p, courseByKey)),
        courseCards: courses.filter((c) => c.card?.show).sort(byOrder).map(toSiteCourseCard),
        // For a shown course card whose course is not inside its programme —
        // only shown cards, so hidden syllabi are not shipped to every visitor.
        coursesByKey: Object.fromEntries(courses.filter((c) => c.card?.show).map((c) => [c.key, toSiteCourse(c)])),
        intakes: intakeStatusFrom(programs),
    };
}
