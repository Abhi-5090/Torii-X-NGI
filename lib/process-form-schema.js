// The registration form that belongs to a selection process (a placement
// drive, a hiring process, a programme intake…). PURE — no database, no
// React — so the admin's form builder, the student's form on the website and
// the API routes all run exactly the same checks.
//
// Shape stored on a process (ngi_selection_processes.registration):
//   {
//     enabled: true,              // false → no Register button at all
//     access: 'open' | 'eligibility',     // anyone, or only USNs on the uploaded list
//     eligibility: { listId, fileName, count, columns, usnColumn, nameColumn,
//                    branchColumn, showColumns } | null,   // when access = 'eligibility'
//     status: 'open' | 'hold' | 'closed',  // the admin's switch
//     opensAt: '2026-12-10T10:00' | '',    // optional, India time (IST) — before it: on hold
//     closesAt: '2026-12-20T18:00' | '',   // optional, India time (IST) — from it: closed
//     buttonLabel: 'Register Now',
//     successMessage: '…',        // shown after a student registers
//     whatsapp: { link, kind: 'group'|'community'|'channel', note } | null,
//                                  // the invite shown ONLY after a successful registration
//     fields: [{ id, label, type, required, placeholder, help, options, unique, min, max }],
//   }
//
// Answers are stored by field `id`, which is kept when a field is renamed, so
// renaming "Mobile" to "Mobile Number" never orphans what students already sent.

import { clean, slugify } from './catalog-schema';

export const FIELD_TYPES = [
    { value: 'text', label: 'Short text' },
    { value: 'textarea', label: 'Paragraph' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Mobile number' },
    { value: 'number', label: 'Number' },
    { value: 'date', label: 'Date' },
    { value: 'url', label: 'Link (URL)' },
    { value: 'select', label: 'Dropdown' },
    { value: 'radio', label: 'Single choice' },
    { value: 'checkboxes', label: 'Multiple choice' },
    { value: 'file', label: 'File upload' },
];
const TYPE_VALUES = FIELD_TYPES.map((t) => t.value);
export const CHOICE_TYPES = ['select', 'radio', 'checkboxes'];
/**
 * What a "File upload" question accepts. Each kind lists the extensions shown
 * to the student and the MIME types the browser filters by; the server checks
 * the file's real contents (lib/registration-files.js), not just its name.
 */
export const FILE_KINDS = [
    { value: 'pdf', label: 'PDF only', ext: ['pdf'], mime: ['application/pdf'] },
    { value: 'doc', label: 'PDF or Word', ext: ['pdf', 'doc', 'docx'], mime: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] },
    { value: 'image', label: 'Image (JPG, PNG)', ext: ['jpg', 'jpeg', 'png', 'webp'], mime: ['image/jpeg', 'image/png', 'image/webp'] },
    { value: 'any', label: 'PDF, Word or image', ext: ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp'], mime: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png', 'image/webp'] },
];
export const fileKindOf = (value) => FILE_KINDS.find((k) => k.value === value) || FILE_KINDS[0];
/** Largest file a student may upload, in MB (the request must stay under the host's 4.5 MB limit). */
export const FILE_MAX_MB = [1, 2, 3, 4];
export const DEFAULT_FILE_MB = 2;

/** "PDF · up to 2 MB" */
export const fileRuleText = (f) => `${fileKindOf(f.accept).ext.filter((e) => e !== 'jpeg').map((e) => e.toUpperCase()).join(', ')} · up to ${f.maxMB || DEFAULT_FILE_MB} MB`;

/** Types where "one registration per value" makes sense (roll number, email, mobile). */
export const UNIQUE_TYPES = ['text', 'email', 'phone', 'number'];

export const FORM_LIMITS = {
    fields: { min: 1, max: 30 },
    label: { min: 2, max: 80 },
    placeholder: { max: 80 },
    help: { max: 200 },
    option: { min: 1, max: 80 },
    options: { min: 2, max: 40 },
    buttonLabel: { min: 2, max: 28 },
    successMessage: { max: 400 },
    whatsappNote: { max: 200 },
    // What a student may type.
    text: 300,
    textarea: 2000,
    url: 500,
};

// ── WhatsApp invite (shown after registering) ───────────────────────────────
export const WHATSAPP_KINDS = [
    { value: 'group', label: 'Group', noun: 'WhatsApp group', join: 'Join the WhatsApp Group' },
    { value: 'community', label: 'Community', noun: 'WhatsApp community', join: 'Join the WhatsApp Community' },
    { value: 'channel', label: 'Channel', noun: 'WhatsApp channel', join: 'Follow the WhatsApp Channel' },
];
export const whatsappKindOf = (value) => WHATSAPP_KINDS.find((k) => k.value === value) || WHATSAPP_KINDS[0];
/** What the student reads above the Join button when the admin wrote nothing. */
export const whatsappDefaultNote = (kind) => `Every update for this process — test links, shortlists and schedules — is shared in the ${whatsappKindOf(kind).noun}. Join now so you do not miss any of them.`;

/**
 * A WhatsApp invite link, cleaned: 'chat.whatsapp.com/AbC…' → 'https://chat.whatsapp.com/AbC…'.
 * Only WhatsApp's own addresses are accepted, so the button can never send a
 * student to some other site. Returns { url, channel } or { error }.
 *   chat.whatsapp.com/<code>          group or community invite
 *   whatsapp.com/channel/<id>         channel
 *   wa.me/<…>                         WhatsApp short link
 */
export function parseWhatsAppLink(raw) {
    const text = clean(raw).replace(/\s+/g, '');
    if (!text) return { url: '' };
    let u;
    try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { u = null; }
    const bad = { error: 'Paste the invite link from WhatsApp — it looks like https://chat.whatsapp.com/…' };
    if (!u || !['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.port) return bad;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    let channel = false;
    if (host === 'chat.whatsapp.com') {
        if (!/^\/(invite\/)?[A-Za-z0-9_-]{10,64}$/.test(path)) return { error: 'That group invite link looks incomplete — copy it again from WhatsApp (Group info → Invite via link).' };
    } else if (host === 'whatsapp.com') {
        if (!/^\/channel\/[A-Za-z0-9_-]{10,64}$/.test(path)) return bad;
        channel = true;
    } else if (host === 'wa.me') {
        if (!/^\/[A-Za-z0-9_/-]{2,80}$/.test(path)) return bad;
        channel = path.startsWith('/channel/');
    } else {
        return bad;
    }
    const url = `https://${host}${path}${u.search}`;
    if (url.length > 300) return bad;
    return { url, channel };
}

/** Who may register: anyone, or only candidates on the uploaded eligibility list. */
export const REG_ACCESS = [
    { value: 'open', label: 'Open registration', hint: 'Anyone can register' },
    { value: 'eligibility', label: 'Eligible candidates only', hint: 'Only USNs on your Excel list' },
];

export const ELIGIBILITY_LIMITS = {
    rows: 20000,
    columns: 50,
    cell: 300,
    header: 80,
    fileBytes: 4 * 1024 * 1024,
};

export const REG_STATUSES = [
    { value: 'open', label: 'Open' },
    { value: 'hold', label: 'On hold' },
    { value: 'closed', label: 'Closed' },
];
const STATUS_VALUES = REG_STATUSES.map((s) => s.value);

const asArray = (v) => (Array.isArray(v) ? v : []);
const num = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

/** The fields a new process starts with — every one can be edited or removed. */
export function defaultRegistrationFields() {
    return [
        { id: 'full-name', label: 'Full Name', type: 'text', required: true, placeholder: 'As on your college ID', help: '', options: [], unique: false, min: null, max: null },
        { id: 'roll-number', label: 'Roll Number', type: 'text', required: true, placeholder: 'e.g. 1NC22CS001', help: '', options: [], unique: true, min: null, max: null },
        { id: 'college-email', label: 'College Email', type: 'email', required: true, placeholder: 'you@ncetmail.com', help: '', options: [], unique: true, min: null, max: null },
        { id: 'mobile-number', label: 'Mobile Number', type: 'phone', required: true, placeholder: '10-digit mobile number', help: '', options: [], unique: false, min: null, max: null },
        {
            id: 'branch', label: 'Branch', type: 'select', required: true, placeholder: '', help: '', unique: false, min: null, max: null,
            options: [
                'Computer Science & Engineering (CSE)',
                'Artificial Intelligence & Machine Learning (AIML)',
                'Information Science & Engineering (ISE)',
                'Data Science (DS)',
                'Internet of Things (IOT)',
                'Electronics & Communication Engineering (ECE)',
            ],
        },
        { id: 'passout-year', label: 'Passout Year', type: 'radio', required: true, placeholder: '', help: '', options: ['2026', '2027', '2028', '2029'], unique: false, min: null, max: null },
        { id: 'cgpa', label: 'Current CGPA', type: 'number', required: true, placeholder: 'e.g. 8.2', help: 'On a 10-point scale.', options: [], unique: false, min: 0, max: 10 },
        { id: 'active-backlogs', label: 'Active Backlogs', type: 'number', required: true, placeholder: '0', help: '', options: [], unique: false, min: 0, max: 60 },
        { id: 'resume', label: 'Resume', type: 'file', required: false, placeholder: '', help: 'Your latest resume as a PDF.', options: [], unique: false, min: null, max: null, accept: 'pdf', maxMB: 2 },
    ];
}

/**
 * Extra questions an eligibility-based form starts with: name, branch, CGPA…
 * already come from the list, so only ask what it does not have.
 */
export function defaultEligibilityFields() {
    return [
        { id: 'mobile-number', label: 'Mobile Number', type: 'phone', required: true, placeholder: '10-digit mobile number', help: 'The number we can reach you on for this drive.', options: [], unique: false, min: null, max: null },
        { id: 'personal-email', label: 'Personal Email', type: 'email', required: false, placeholder: 'you@gmail.com', help: '', options: [], unique: false, min: null, max: null },
        { id: 'resume', label: 'Resume', type: 'file', required: false, placeholder: '', help: 'Your latest resume as a PDF.', options: [], unique: false, min: null, max: null, accept: 'pdf', maxMB: 2 },
    ];
}

/**
 * A USN / roll number as it is matched: capitals, no spaces or punctuation —
 * so " 1nc22cs001 ", "1NC22CS001" and "1NC-22-CS-001" are the same student.
 */
export const normalizeUsn = (raw) => String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);

/** The "one registration per student" key of an eligibility-based registration. */
export const usnKey = (processId, usn) => `${processId}|__usn|${normalizeUsn(usn)}`;

export const DEFAULT_SUCCESS_MESSAGE = 'You are registered. Keep your registration ID — every update about the next stage reaches you on the website and the WhatsApp community.';

export const defaultRegistration = () => ({
    enabled: true,
    access: 'open',
    eligibility: null,
    status: 'open',
    opensAt: '',
    closesAt: '',
    buttonLabel: 'Register Now',
    successMessage: DEFAULT_SUCCESS_MESSAGE,
    whatsapp: null,
    fields: defaultRegistrationFields(),
});

/** A process stored before registration existed (or the built-in template): no form. */
export const NO_REGISTRATION = { enabled: false, access: 'open', eligibility: null, status: 'closed', opensAt: '', closesAt: '', buttonLabel: 'Register Now', successMessage: '', whatsapp: null, fields: [] };

// ── Closing time (always India time) ────────────────────────────────────────

const CLOSES_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** '2026-12-20T18:00' (IST, from <input type="datetime-local">) → Date, or null. */
export function closesAtDate(value) {
    if (!value || !CLOSES_RE.test(value)) return null;
    const d = new Date(`${value}:00+05:30`);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** "Sun, 20 Dec 2026, 6:00 pm" in IST. */
export function formatClosesAt(value) {
    const d = closesAtDate(value);
    if (!d) return '';
    return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });
}

/** Same parser for the opening time ('2026-12-10T10:00', IST). */
export const opensAtDate = closesAtDate;
export const formatOpensAt = formatClosesAt;

/**
 * 'off' (no form), 'open', 'hold' or 'closed':
 *   Closed            → closed (the website shows no Register button at all)
 *   past "Closes at"  → closed (pick a later closing time to reopen)
 *   before "Opens at" → hold   (the button shows; it says how long until it opens)
 *   On hold, no time  → hold   until the admin switches it to Open
 *   otherwise         → open   (an On hold form opens by itself at "Opens at")
 */
export function registrationState(reg, now = new Date()) {
    if (!reg?.enabled) return 'off';
    // An eligibility form may ask nothing beyond the USN (details come from the list).
    if (reg.access === 'eligibility' ? !reg.eligibility?.listId : !asArray(reg.fields).length) return 'off';
    const status = STATUS_VALUES.includes(reg.status) ? reg.status : 'closed';
    if (status === 'closed') return 'closed';
    const closes = closesAtDate(reg.closesAt);
    if (closes && now >= closes) return 'closed';
    const opens = opensAtDate(reg.opensAt);
    if (opens && now < opens) return 'hold';
    if (status === 'hold' && !opens) return 'hold';
    return 'open';
}

/**
 * The website's view of the same rule, on the visitor's clock: the page may
 * have been rendered before "Opens at" / "Closes at" passed. `reg` is the
 * public shape from toSiteProcess ({ state, opensAt, closesAt }).
 */
export function liveRegistrationState(reg, nowMs = Date.now()) {
    const state = reg?.state || 'off';
    if (state === 'off' || state === 'closed') return state;
    const closes = closesAtDate(reg.closesAt);
    if (closes && nowMs >= closes.getTime()) return 'closed';
    if (state === 'hold') {
        const opens = opensAtDate(reg.opensAt);
        return opens && nowMs >= opens.getTime() ? 'open' : 'hold';
    }
    return 'open';
}

/**
 * What the register / eligibility / upload APIs answer when the form is not
 * open: { hold, closed, opensAt, message } (sent with status 403).
 */
export function notOpenReply(reg, state, processName = 'this process') {
    if (state === 'hold') {
        const when = formatOpensAt(reg?.opensAt);
        return {
            success: false,
            hold: true,
            opensAt: when ? reg.opensAt : '',
            message: when ? `Registrations for ${processName} open on ${when}.` : `Registrations for ${processName} are on hold. They will open soon.`,
        };
    }
    const closes = closesAtDate(reg?.closesAt);
    const when = closes && closes <= new Date() ? formatClosesAt(reg.closesAt) : '';
    return { success: false, closed: true, message: when ? `Registrations closed on ${when}.` : `Registrations for ${processName} are closed.` };
}

// ── The admin's form builder ────────────────────────────────────────────────

function lengthError(label, value, { min = 0, max }, required = true) {
    if (!value) return required && min > 0 ? `Please enter the ${label}.` : null;
    if (value.length < min) return `The ${label} is too short (at least ${min} characters).`;
    if (value.length > max) return `The ${label} is too long (at most ${max} characters).`;
    return null;
}

/**
 * Validates the registration block of a process. Error keys are prefixed
 * 'registration.' ('registration.fields.2.label', …) so they sit beside the
 * process's own errors. Returns { ok, errors, value }.
 */
export function validateRegistrationConfig(raw) {
    const L = FORM_LIMITS;
    const errors = {};
    const put = (k, msg) => { if (msg && !errors[`registration.${k}`]) errors[`registration.${k}`] = msg; };

    if (!raw || typeof raw !== 'object') return { ok: true, errors, value: { ...NO_REGISTRATION } };

    const enabled = raw.enabled === true;
    const access = raw.access === 'eligibility' ? 'eligibility' : 'open';
    let eligibility = null;
    if (access === 'eligibility') {
        const e = raw.eligibility && typeof raw.eligibility === 'object' ? raw.eligibility : {};
        const listId = /^[a-f0-9]{24}$/.test(String(e.listId || '')) ? String(e.listId) : '';
        const columns = asArray(e.columns).map(clean).filter(Boolean).slice(0, ELIGIBILITY_LIMITS.columns);
        const pick = (c) => { const v = clean(c); return v && columns.includes(v) ? v : ''; };
        if (enabled && !listId) put('eligibility', 'Upload the eligibility list (Excel) — only candidates on it can register.');
        const usnColumn = pick(e.usnColumn);
        if (enabled && listId && !usnColumn) put('eligibility.usnColumn', 'Choose the column that holds the USN.');
        eligibility = listId ? {
            listId,
            fileName: clean(e.fileName).slice(0, 160),
            count: Math.max(0, Math.floor(Number(e.count) || 0)),
            columns,
            usnColumn,
            nameColumn: pick(e.nameColumn),
            branchColumn: pick(e.branchColumn),
            showColumns: [...new Set(asArray(e.showColumns).map(pick).filter(Boolean))],
        } : null;
    }
    const status = STATUS_VALUES.includes(raw.status) ? raw.status : 'open';
    const opensAt = clean(raw.opensAt);
    if (opensAt && !opensAtDate(opensAt)) put('opensAt', 'Please pick a valid opening date and time.');
    const closesAt = clean(raw.closesAt);
    if (closesAt && !closesAtDate(closesAt)) put('closesAt', 'Please pick a valid closing date and time.');
    if (opensAtDate(opensAt) && closesAtDate(closesAt) && closesAtDate(closesAt) <= opensAtDate(opensAt)) {
        put('closesAt', 'The closing time must be after the opening time.');
    }
    const buttonLabel = clean(raw.buttonLabel) || 'Register Now';
    put('buttonLabel', lengthError('button text', buttonLabel, L.buttonLabel));
    const successMessage = clean(raw.successMessage);
    put('successMessage', lengthError('success message', successMessage, L.successMessage, false));

    // The WhatsApp invite: optional; when given it must be a real WhatsApp link.
    let whatsapp = null;
    if (raw.whatsapp && typeof raw.whatsapp === 'object') {
        const w = raw.whatsapp;
        const link = parseWhatsAppLink(w.link);
        const note = clean(w.note);
        put('whatsapp.note', lengthError('WhatsApp message', note, L.whatsappNote, false));
        if (link.error) put('whatsapp.link', link.error);
        else if (!link.url) put('whatsapp.link', 'Paste the WhatsApp invite link, or switch the WhatsApp invite off.');
        else {
            // A channel link is always a channel; an invite link is a group or community.
            const kind = link.channel ? 'channel' : (w.kind === 'community' ? 'community' : 'group');
            whatsapp = { link: link.url, kind, note };
        }
    }

    const rawFields = asArray(raw.fields);
    if (enabled && access === 'open' && !rawFields.length) put('fields', 'Add at least one field, or switch registration off.');
    if (rawFields.length > L.fields.max) put('fields', `Please keep the form to at most ${L.fields.max} fields.`);

    const usedIds = new Set();
    const fields = rawFields.slice(0, L.fields.max).map((f = {}, i) => {
        const k = (name) => `fields.${i}.${name}`;
        const label = clean(f.label);
        put(k('label'), lengthError('question', label, L.label));
        const type = TYPE_VALUES.includes(f.type) ? f.type : 'text';
        const placeholder = clean(f.placeholder);
        put(k('placeholder'), lengthError('placeholder', placeholder, L.placeholder, false));
        const help = clean(f.help);
        put(k('help'), lengthError('help text', help, L.help, false));

        let options = [];
        if (CHOICE_TYPES.includes(type)) {
            options = [...new Set(asArray(f.options).map(clean).filter(Boolean))];
            if (options.length < L.options.min) put(k('options'), 'Add at least two choices.');
            if (options.length > L.options.max) put(k('options'), `At most ${L.options.max} choices.`);
            if (options.some((o) => o.length > L.option.max)) put(k('options'), `Each choice at most ${L.option.max} characters.`);
        }

        let min = null;
        let max = null;
        if (type === 'number') {
            min = num(f.min);
            max = num(f.max);
            if (min !== null && max !== null && min > max) put(k('max'), 'The largest value must be at least the smallest.');
        }

        // The id is what answers are stored under: keep the one the field has.
        let id = slugify(clean(f.id) || label || `field-${i + 1}`) || `field-${i + 1}`;
        while (usedIds.has(id)) id = `${id}-${i + 1}`;
        usedIds.add(id);

        const file = type === 'file' ? {
            accept: fileKindOf(f.accept).value,
            maxMB: FILE_MAX_MB.includes(Number(f.maxMB)) ? Number(f.maxMB) : DEFAULT_FILE_MB,
        } : {};

        return {
            id, label, type,
            ...file,
            required: f.required === true,
            placeholder: ['checkboxes', 'radio', 'file'].includes(type) ? '' : placeholder,
            help,
            options,
            unique: UNIQUE_TYPES.includes(type) && f.unique === true,
            min, max,
        };
    });

    const ok = Object.keys(errors).length === 0;
    return { ok, errors, value: { enabled, access, eligibility, status, opensAt, closesAt, buttonLabel, successMessage, whatsapp, fields } };
}

// ── A student's answers ─────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^https?:\/\/[^\s/$.?#][^\s]*\.[^\s]+$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strips +91 / 0 prefixes, spaces, dashes and brackets so paste-from-contacts works. */
export const normalizePhone = (raw) => {
    const digits = String(raw ?? '').replace(/[^\d]/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
};

/** How a value is compared for "one registration per value". */
export const uniqueValueOf = (field, value) => {
    if (value === undefined || value === null || value === '') return '';
    if (field.type === 'phone') return normalizePhone(value);
    return String(value).toLowerCase().replace(/\s+/g, '');
};

const blank = (v) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);

/**
 * Checks the answers against the form. `raw` is { [fieldId]: value }.
 * Returns { ok, errors: { [fieldId]: message }, value: { [fieldId]: cleanValue } }.
 * Values: strings, a number for 'number', an array of strings for 'checkboxes'.
 */
export function validateAnswers(fields = [], raw = {}) {
    const L = FORM_LIMITS;
    const errors = {};
    const value = {};
    const answers = raw && typeof raw === 'object' ? raw : {};

    for (const f of fields) {
        const v = answers[f.id];
        if (blank(v)) {
            if (f.required) errors[f.id] = f.type === 'checkboxes' ? 'Please pick at least one.' : CHOICE_TYPES.includes(f.type) ? 'Please choose one.' : 'This is required.';
            continue;
        }
        switch (f.type) {
            case 'email': {
                const s = clean(v).toLowerCase();
                if (s.length > 160 || !EMAIL_RE.test(s)) errors[f.id] = 'Please enter a valid email address.';
                else value[f.id] = s;
                break;
            }
            case 'phone': {
                const s = normalizePhone(v);
                if (!/^[6-9]\d{9}$/.test(s)) errors[f.id] = 'Please enter a valid 10-digit mobile number.';
                else value[f.id] = s;
                break;
            }
            case 'number': {
                const n = Number(String(v).trim());
                if (String(v).trim() === '' || !Number.isFinite(n)) errors[f.id] = 'Please enter a number.';
                else if (f.min !== null && f.min !== undefined && n < f.min) errors[f.id] = `The smallest allowed is ${f.min}.`;
                else if (f.max !== null && f.max !== undefined && n > f.max) errors[f.id] = `The largest allowed is ${f.max}.`;
                else value[f.id] = n;
                break;
            }
            case 'date': {
                const s = clean(v);
                if (!DATE_RE.test(s) || Number.isNaN(new Date(s).getTime())) errors[f.id] = 'Please pick a valid date.';
                else value[f.id] = s;
                break;
            }
            case 'url': {
                const s = clean(v);
                if (s.length > L.url || !URL_RE.test(s)) errors[f.id] = 'Please paste a full link starting with https://';
                else value[f.id] = s;
                break;
            }
            case 'select':
            case 'radio': {
                const s = clean(v);
                if (!f.options.includes(s)) errors[f.id] = 'Please choose one of the options.';
                else value[f.id] = s;
                break;
            }
            case 'checkboxes': {
                const picked = [...new Set(asArray(v).map(clean))];
                if (!picked.length || picked.some((p) => !f.options.includes(p))) errors[f.id] = 'Please choose from the options.';
                else value[f.id] = f.options.filter((o) => picked.includes(o)); // in the form's order
                break;
            }
            case 'file': {
                // { fileId, name, size } from /api/selection/upload. The server
                // checks the file really was uploaded for this question.
                const id = v && typeof v === 'object' ? String(v.fileId || '') : '';
                if (!/^[a-f0-9]{24}$/.test(id)) errors[f.id] = 'Please upload the file again.';
                else value[f.id] = { fileId: id, name: clean(v.name).slice(0, 160) || 'file', size: Math.max(0, Math.floor(Number(v.size) || 0)) };
                break;
            }
            case 'textarea': {
                const s = String(v).replace(/\r\n/g, '\n').trim();
                if (s.length > L.textarea) errors[f.id] = `Please keep it under ${L.textarea} characters.`;
                else value[f.id] = s;
                break;
            }
            default: {
                const s = clean(v);
                if (s.length > L.text) errors[f.id] = `Please keep it under ${L.text} characters.`;
                else value[f.id] = s;
            }
        }
    }

    return { ok: Object.keys(errors).length === 0, errors, value };
}

/** An answer as one line of text (the admin table and the Excel sheet). */
export function answerText(field, v) {
    if (v === undefined || v === null || v === '') return '';
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'object') return v.name || '';
    return String(v);
}
