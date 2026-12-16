// Shapes, limits and validation for Admin → Website (section visibility, the
// "Who We Are" hero and the selection processes). PURE — no database, no
// React — so the admin forms and the API routes run exactly the same checks
// (the same arrangement as lib/registration-schema.js and catalog-schema.js).

import { clean, slugify, isCatalogImage } from './catalog-schema';
import { validateRegistrationConfig, registrationState, NO_REGISTRATION } from './process-form-schema';
import { validateAttachments, ATTACHMENT_LIMITS } from './attachment-schema';

// ── Sections ────────────────────────────────────────────────────────────────

// Every landing-page section an admin can hide. `anchor` is the element id the
// header and footer link to; hiding a section removes it AND those links.
export const SITE_SECTIONS = [
    { key: 'who-we-are', label: 'Who We Are', hint: 'The hero: headline, rotating phrase, stats and photo gallery.' },
    { key: 'colleges', label: 'One Group · 7 Institutions', hint: 'The NGI colleges orbit (its colleges are set in code).' },
    { key: 'programs', label: 'Programs We Offer', hint: 'The programme carousel.' },
    { key: 'courses', label: 'Courses We Offer', hint: 'The course cards and their syllabi.' },
    { key: 'selection-process', label: 'Selection Process', hint: 'Shown only while at least one process is switched on.' },
    { key: 'events', label: 'Moments That Define Us', hint: 'The events carousel.' },
    { key: 'team', label: 'Meet the Team', hint: 'The team spotlight.' },
];
export const SITE_SECTION_KEYS = SITE_SECTIONS.map((s) => s.key);

export function validateSections(raw = {}) {
    const hidden = [...new Set((Array.isArray(raw.hidden) ? raw.hidden : []).map(clean))];
    const unknown = hidden.find((k) => !SITE_SECTION_KEYS.includes(k));
    if (unknown) return { ok: false, errors: { hidden: `Unknown section “${unknown}”.` } };
    return { ok: true, value: { hidden }, errors: {} };
}

// ── Who We Are ──────────────────────────────────────────────────────────────

// Where a hero button can point. Only sections on the page — a button aimed
// at a hidden section is dropped on the site rather than scrolling nowhere.
export const CTA_TARGETS = [
    { value: '#programs', label: 'Programs We Offer' },
    { value: '#courses', label: 'Courses We Offer' },
    { value: '#selection-process', label: 'Selection Process' },
    { value: '#events', label: 'Moments That Define Us' },
    { value: '#team', label: 'Meet the Team' },
    { value: '#contact', label: 'Contact (footer)' },
];
const CTA_TARGET_VALUES = CTA_TARGETS.map((t) => t.value);

export const HERO_LIMITS = {
    lead: { min: 2, max: 60 },
    phrase: { min: 2, max: 40 },
    phrases: { min: 1, max: 8 },
    paragraph: { min: 20, max: 420 },
    ctaLabel: { min: 2, max: 32 },
    ctas: { max: 2 },
    statValue: { min: 1, max: 8 },
    statLabel: { min: 2, max: 28 },
    stats: { max: 4 },
    slideTitle: { min: 2, max: 60 },
    slideCaption: { min: 0, max: 220 },
    slides: { max: 24 },
};

function lengthError(label, value, { min, max }, required = true) {
    if (!value) return required && min > 0 ? `Please enter the ${label}.` : null;
    if (value.length < min) return `The ${label} is too short (at least ${min} characters).`;
    if (value.length > max) return `The ${label} is too long (at most ${max} characters).`;
    return null;
}

const asArray = (v) => (Array.isArray(v) ? v : []);
const picture = (raw) => (raw && typeof raw === 'object' && raw.src ? { src: clean(raw.src) } : null);

/** Returns { ok, value, errors }. Error keys: 'lead', 'phrases', 'ctas.0.label', 'slides.3.image', … */
export function validateHero(raw = {}) {
    const L = HERO_LIMITS;
    const errors = {};
    const put = (k, msg) => { if (msg && !errors[k]) errors[k] = msg; };

    const lead = clean(raw.lead);
    put('lead', lengthError('headline', lead, L.lead));

    const phrases = [...new Set(asArray(raw.phrases).map(clean).filter(Boolean))];
    if (!phrases.length) put('phrases', 'Add at least one highlighted phrase.');
    if (phrases.length > L.phrases.max) put('phrases', `Please keep it to at most ${L.phrases.max} phrases.`);
    const badPhrase = phrases.findIndex((p) => p.length < L.phrase.min || p.length > L.phrase.max);
    if (badPhrase >= 0) put('phrases', `Phrase ${badPhrase + 1} should be ${L.phrase.min}–${L.phrase.max} characters.`);

    const paragraph = clean(raw.paragraph);
    put('paragraph', lengthError('paragraph', paragraph, L.paragraph));

    const ctas = asArray(raw.ctas).slice(0, L.ctas.max + 1).map((c, i) => {
        const label = clean(c?.label);
        const target = clean(c?.target);
        put(`ctas.${i}.label`, lengthError('button text', label, L.ctaLabel));
        if (!CTA_TARGET_VALUES.includes(target)) put(`ctas.${i}.target`, 'Choose where the button goes.');
        return { label, target };
    });
    if (ctas.length > L.ctas.max) put('ctas', `At most ${L.ctas.max} buttons.`);

    const stats = asArray(raw.stats).slice(0, L.stats.max + 1).map((s, i) => {
        const value = clean(s?.value);
        const label = clean(s?.label);
        put(`stats.${i}.value`, lengthError('number', value, L.statValue));
        put(`stats.${i}.label`, lengthError('label', label, L.statLabel));
        return { value, label };
    });
    if (stats.length > L.stats.max) put('stats', `At most ${L.stats.max} stats.`);

    const usedKeys = new Set();
    const slides = asArray(raw.slides).slice(0, L.slides.max + 1).map((s, i) => {
        const title = clean(s?.title);
        const caption = clean(s?.caption);
        const image = picture(s?.image);
        put(`slides.${i}.title`, lengthError('slide title', title, L.slideTitle));
        put(`slides.${i}.caption`, lengthError('caption', caption, L.slideCaption, false));
        if (!image) put(`slides.${i}.image`, 'Please upload a photo.');
        else if (!isCatalogImage(image.src)) put(`slides.${i}.image`, 'That photo is not one uploaded here.');
        // Stable per-slide key (React list key on the site); kept across edits.
        let key = slugify(clean(s?.key) || title || `slide-${i + 1}`);
        while (usedKeys.has(key)) key = `${key}-${i + 1}`;
        usedKeys.add(key);
        return { key, title, caption, image, visible: s?.visible !== false };
    });
    if (slides.length > L.slides.max) put('slides', `At most ${L.slides.max} slides.`);
    if (!slides.some((s) => s.visible)) put('slides', 'Keep at least one slide switched on — the gallery cannot be empty.');

    const ok = Object.keys(errors).length === 0;
    return { ok, errors, value: ok ? { lead, phrases, paragraph, ctas, stats, slides } : null };
}

// ── Selection processes ─────────────────────────────────────────────────────

// Must match SELECTION_ICONS in components/ngi/selection-icons.jsx.
export const STEP_ICON_KEYS = ['campus', 'form', 'monitor', 'code', 'shield', 'mic', 'chat', 'trophy', 'calendar', 'users', 'clipboard', 'star'];

// A badge tone: '' is the normal look, 'closed' the danger look the closed
// registration stage uses ("Status · Closed").
export const BADGE_TONES = [
    { value: '', label: 'Normal' },
    { value: 'closed', label: 'Closed (red)' },
];

export const PROCESS_LIMITS = {
    name: { min: 2, max: 60 },
    subtitle: { min: 0, max: 80 },
    intro: { min: 0, max: 320 },
    steps: { min: 1, max: 20 },
    stepTitle: { min: 2, max: 90 },
    kicker: { min: 0, max: 40 },
    gate: { min: 0, max: 140 },
    badgeLabel: { min: 1, max: 24 },
    badgeValue: { min: 1, max: 60 },
    badges: { max: 6 },
    summary: { min: 0, max: 600 },
    chipsLabel: { min: 0, max: 24 },
    chip: { min: 1, max: 40 },
    chips: { max: 12 },
    note: { min: 0, max: 400 },
    channel: { min: 2, max: 40 },
    channels: { max: 6 },
    outcome: { min: 0, max: 220 },
    resultsNote: { min: 0, max: 220 },
    resultsColumns: { max: 50 },
};

/** Returns { ok, value, errors }. Step errors are keyed 'steps.2.title', … */
export function validateProcess(raw = {}) {
    const L = PROCESS_LIMITS;
    const errors = {};
    const put = (k, msg) => { if (msg && !errors[k]) errors[k] = msg; };

    const name = clean(raw.name);
    const subtitle = clean(raw.subtitle);
    const intro = clean(raw.intro);
    put('name', lengthError('process name', name, L.name));
    put('subtitle', lengthError('subtitle', subtitle, L.subtitle, false));
    put('intro', lengthError('introduction', intro, L.intro, false));

    const rawSteps = asArray(raw.steps);
    if (!rawSteps.length) put('steps', 'Add at least one stage.');
    if (rawSteps.length > L.steps.max) put('steps', `Please keep it to at most ${L.steps.max} stages.`);

    const usedIds = new Set();
    const steps = rawSteps.slice(0, L.steps.max).map((s = {}, i) => {
        const k = (f) => `steps.${i}.${f}`;
        const title = clean(s.title);
        put(k('title'), lengthError('stage title', title, L.stepTitle));
        const kicker = clean(s.kicker);
        put(k('kicker'), lengthError('kicker', kicker, L.kicker, false));
        const icon = STEP_ICON_KEYS.includes(clean(s.icon)) ? clean(s.icon) : 'form';
        const gate = clean(s.gate);
        put(k('gate'), lengthError('shortlisting note', gate, L.gate, false));
        const summary = clean(s.summary);
        put(k('summary'), lengthError('description', summary, L.summary, false));
        const note = clean(s.note);
        put(k('note'), lengthError('note', note, L.note, false));
        const outcome = clean(s.outcome);
        put(k('outcome'), lengthError('outcome', outcome, L.outcome, false));
        const chipsLabel = clean(s.chipsLabel);
        put(k('chipsLabel'), lengthError('chips heading', chipsLabel, L.chipsLabel, false));

        const badges = asArray(s.badges).map((b) => ({ label: clean(b?.label), value: clean(b?.value), tone: b?.tone === 'closed' ? 'closed' : '' }))
            .filter((b) => b.label || b.value);
        if (badges.length > L.badges.max) put(k('badges'), `At most ${L.badges.max} details.`);
        badges.forEach((b, j) => {
            if (!b.label || !b.value) put(k('badges'), `Detail ${j + 1} needs both a label and a value.`);
            else if (b.label.length > L.badgeLabel.max || b.value.length > L.badgeValue.max) put(k('badges'), `Detail ${j + 1} is too long.`);
        });

        const chips = [...new Set(asArray(s.chips).map(clean).filter(Boolean))];
        if (chips.length > L.chips.max) put(k('chips'), `At most ${L.chips.max} chips.`);
        if (chips.some((c) => c.length > L.chip.max)) put(k('chips'), `Each chip at most ${L.chip.max} characters.`);
        if (chips.length && !chipsLabel) put(k('chipsLabel'), 'Give the chips a heading (e.g. “Topics”).');

        const channels = [...new Set(asArray(s.channels).map(clean).filter(Boolean))];
        if (channels.length > L.channels.max) put(k('channels'), `At most ${L.channels.max} channels.`);
        if (channels.some((c) => c.length > L.channel.max)) put(k('channels'), `Each channel at most ${L.channel.max} characters.`);

        // Results: the shortlist announced for this stage (an uploaded sheet).
        // The list itself is checked against the database when published.
        let results = null;
        if (s.results && typeof s.results === 'object' && /^[a-f0-9]{24}$/.test(String(s.results.listId || ''))) {
            const show = [...new Set(asArray(s.results.show).map(clean).filter(Boolean))].slice(0, L.resultsColumns.max);
            const resultsNote = clean(s.results.note);
            put(k('resultsNote'), lengthError('results message', resultsNote, L.resultsNote, false));
            if (!show.length) put(k('results'), 'Pick at least one column to show with the results.');
            results = { listId: String(s.results.listId), show, ...(resultsNote ? { note: resultsNote } : {}) };
        }

        let id = slugify(clean(s.id) || title || `stage-${i + 1}`);
        while (usedIds.has(id)) id = `${id}-${i + 1}`;
        usedIds.add(id);

        // Only fields with content are stored: "a field left out is a field
        // not shown" (selection-process.jsx renders by presence).
        return {
            id, title, icon,
            ...(kicker ? { kicker } : {}),
            ...(gate ? { gate } : {}),
            ...(s.accent ? { accent: true } : {}),
            ...(s.isFinal ? { isFinal: true } : {}),
            ...(badges.length ? { badges } : {}),
            ...(summary ? { summary } : {}),
            ...(chips.length ? { chipsLabel, chips } : {}),
            ...(note ? { note } : {}),
            ...(channels.length ? { channels } : {}),
            ...(outcome ? { outcome } : {}),
            ...(results ? { results } : {}),
        };
    });

    // The 16:9 picture on top of the process (its carousel face). Required:
    // every process on the site leads with its picture.
    const cover = picture(raw.cover);
    if (!cover) put('cover', 'Please upload the 16:9 cover image.');
    else if (!isCatalogImage(cover.src)) put('cover', 'That picture is not one uploaded here.');

    // Flyers, photos and PDFs on the cover (they replace the old status badge).
    const att = validateAttachments(raw.attachments);
    Object.entries(att.errors).forEach(([key, msg]) => put(key, msg));

    const reg = validateRegistrationConfig(raw.registration);
    Object.entries(reg.errors).forEach(([key, msg]) => put(key, msg));

    const ok = Object.keys(errors).length === 0;
    return { ok, errors, value: ok ? { name, subtitle, intro, cover, attachments: att.value, visible: raw.visible !== false, steps, registration: reg.value } : null };
}

// ── Drafts ──────────────────────────────────────────────────────────────────

const DRAFT_MAX_BYTES = 300 * 1024;
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * A draft is the admin's form as it stands — half-finished on purpose, so it
 * is NOT validated like a process. It is only trimmed to the known fields and
 * a sane size; nothing in it reaches the website until "Save Changes" runs the
 * full validateProcess() on it. Returns null for something that is not a form.
 */
export function sanitizeDraft(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    let size = 0;
    try { size = JSON.stringify(raw).length; } catch { return null; }
    if (size > DRAFT_MAX_BYTES) return null;
    const cover = raw.cover && typeof raw.cover === 'object' && isCatalogImage(raw.cover.src) ? { src: raw.cover.src } : null;
    return {
        name: str(raw.name, 200),
        subtitle: str(raw.subtitle, 200),
        intro: str(raw.intro, 1000),
        cover,
        // Kept as the admin left them; only well-formed ones (validated on publish).
        attachments: Array.isArray(raw.attachments)
            ? raw.attachments.slice(0, ATTACHMENT_LIMITS.items).filter((a) => a && typeof a === 'object' && Array.isArray(a.pages))
                .map((a) => ({ ...validateAttachments([a]).value[0], id: str(a.id, 24) }))
            : [],
        visible: raw.visible !== false,
        steps: Array.isArray(raw.steps) ? raw.steps.slice(0, PROCESS_LIMITS.steps.max + 5).filter((x) => x && typeof x === 'object') : [],
        registration: raw.registration && typeof raw.registration === 'object' && !Array.isArray(raw.registration) ? raw.registration : null,
    };
}

// ── Derived values (never stored) ───────────────────────────────────────────

// The funnel has four widths (tier-0 … tier-3 in _ngi-sections.scss).
export const MAX_TIER = 3;

/**
 * A process as selection-process.jsx renders it: stage numbers ("01"), the
 * funnel tier of every stage (how many shortlisting gates come at or before
 * it) and the counts in the meta row. Derived here so reordering or adding a
 * stage can never leave a stale number behind.
 */
export function toSiteProcess(p, now = new Date()) {
    let gates = 0;
    const steps = (p.steps || []).map(({ results, ...s }, i) => {
        if (s.gate) gates += 1;
        return {
            ...s,
            step: String(i + 1).padStart(2, '0'),
            tier: Math.min(MAX_TIER, gates),
            // Only that results are out: the names are fetched when the button is clicked.
            ...(results?.listId && p.id ? {
                results: { count: results.count || 0, note: results.note || '', announcedAt: results.announcedAt ? new Date(results.announcedAt).toISOString() : '' },
            } : {}),
        };
    });
    const reg = p.registration || NO_REGISTRATION;
    const state = p.id ? registrationState(reg, now) : 'off'; // a built-in fallback has no record to register against
    return {
        id: p.id || null,
        key: p.key,
        name: p.name,
        subtitle: p.subtitle || '',
        intro: p.intro || '',
        cover: p.cover?.src || '',
        // On the cover: each opens the viewer (a PDF of 2+ pages turns like a book).
        attachments: (p.attachments || []).map(({ id, name, kind, pages, file }) => ({
            id, name, kind, pages: (pages || []).map(({ src, w, h }) => ({ src, w, h })), file: file ? { src: file.src, name: file.name, size: file.size } : null,
        })),
        // Only what the website needs: no form when registration is off or
        // closed (a closed process shows no Register button at all).
        registration: state === 'off' || state === 'closed' ? { state } : {
            state,
            // 'hold': the button shows, and says how long until it opens.
            opensAt: state === 'hold' ? reg.opensAt || '' : '',
            // 'eligibility': the student first types their USN, checked against the list.
            access: reg.access === 'eligibility' ? 'eligibility' : 'open',
            usnLabel: reg.access === 'eligibility' ? (reg.eligibility?.usnColumn || 'USN') : '',
            closesAt: reg.closesAt || '',
            buttonLabel: reg.buttonLabel || 'Register Now',
            successMessage: reg.successMessage || '',
            fields: (reg.fields || []).map(({ id, label, type, required, placeholder, help, options, min, max, accept, maxMB }) => ({
                id, label, type, required: Boolean(required), placeholder: placeholder || '', help: help || '', options: options || [],
                min: min ?? null, max: max ?? null,
                ...(type === 'file' ? { accept: accept || 'pdf', maxMB: maxMB || 2 } : {}),
            })),
        },
        steps,
        counts: {
            stages: steps.length,
            rounds: steps.filter((s) => s.accent).length,
            gates: steps.filter((s) => s.gate).length,
        },
    };
}
