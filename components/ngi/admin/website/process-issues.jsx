'use client';

import { IconAlert, IconCheckCircle } from '../../dashboard/dashboard-icons';

// "What is still wrong with this process, and where" — the list shown at the
// top of Admin → Website → Selection Process → Add / Edit when Save finds
// problems. Every entry names the section, the stage or question it is in and
// the field, and jumps straight to that field when clicked.
//
// It reads the error keys validateProcess() (lib/site-schema.js) and the API
// return — 'name', 'cover', 'steps.2.title', 'registration.fields.3.options' …
// — so the client check and the server check produce the same list.

const SECTIONS = ['Process details', 'Cover image', 'Attachments', 'Stages', 'Registration form'];

const TOP = {
    name: { section: 'Process details', field: 'Process name', target: 'wp-name' },
    subtitle: { section: 'Process details', field: 'Subtitle', target: 'wp-sub' },
    intro: { section: 'Process details', field: 'Introduction', target: 'wp-name' },
    cover: { section: 'Cover image', field: 'Cover image (16:9)', target: 'wp-cover' },
    attachments: { section: 'Attachments', field: 'Attachments', target: 'wp-att-add', fallback: 'wp-attachments' },
    steps: { section: 'Stages', field: 'Stages', target: 'wp-steps' },
    'registration.opensAt': { section: 'Registration form', field: 'Opens at', target: 'wr-opens' },
    'registration.closesAt': { section: 'Registration form', field: 'Closes at', target: 'wr-closes' },
    'registration.buttonLabel': { section: 'Registration form', field: 'Button text', target: 'wr-button' },
    'registration.successMessage': { section: 'Registration form', field: 'Message after registering', target: 'wr-success' },
    'registration.whatsapp.link': { section: 'Registration form', field: 'WhatsApp invite link', target: 'wr-wa-link' },
    'registration.whatsapp.note': { section: 'Registration form', field: 'WhatsApp message', target: 'wr-wa-note' },
    'registration.eligibility': { section: 'Registration form', field: 'Eligibility list', target: 'wr-elig-drop', fallback: 'wr-elig' },
    'registration.eligibility.usnColumn': { section: 'Registration form', field: 'USN column', target: 'wr-elig-usn' },
    'registration.fields': { section: 'Registration form', field: 'Questions', target: 'wr-questions' },
};

// Stage fields, in the order they appear in a stage, with the id prefix of
// their input (ws-<prefix>-<row key>).
const STEP_FIELDS = [
    ['title', 'Stage title', 't'],
    ['kicker', 'Kicker', 'k'],
    ['gate', 'Shortlisting gate', 'g'],
    ['badges', 'Details', 'b'],
    ['summary', 'Description', 's'],
    ['chipsLabel', 'Chips heading', 'cl'],
    ['chips', 'Chips', 'c'],
    ['note', 'Note', 'n'],
    ['channels', 'How students hear about it', 'ch'],
    ['outcome', 'Outcome', 'o'],
    ['results', 'Results', 'r'],
    ['resultsNote', 'Results message', 'r'],
];

const QUESTION_FIELDS = [
    ['label', 'Question', 'l'],
    ['options', 'Choices', 'o'],
    ['max', 'Largest allowed', 'max'],
    ['placeholder', 'Placeholder', 'p'],
    ['help', 'Help text', 'h'],
];

const two = (i) => String(i + 1).padStart(2, '0');

/**
 * errors → [{ key, section, where, field, message, target, fallback, stepK?, questionK?, order }]
 * sorted top to bottom in the order the form shows them.
 */
export function describeIssues(errors = {}, form) {
    const issues = [];
    for (const [key, message] of Object.entries(errors || {})) {
        if (!message) continue;
        if (TOP[key]) {
            const t = TOP[key];
            issues.push({ key, ...t, where: '', message, fallback: t.fallback || t.target, order: [SECTIONS.indexOf(t.section), -1, Object.keys(TOP).indexOf(key)] });
            continue;
        }
        let m = /^attachments\.(\d+)\.(name|pages)$/.exec(key);
        if (m) {
            const i = Number(m[1]);
            const a = form?.attachments?.[i];
            issues.push({
                key, section: 'Attachments', message,
                where: `Attachment ${i + 1} · ${a?.name?.trim() || 'Untitled'}`,
                field: m[2] === 'name' ? 'Name' : 'File',
                target: `wa-name-${i}`,
                fallback: 'wp-attachments',
                order: [SECTIONS.indexOf('Attachments'), i, m[2] === 'name' ? 0 : 1],
            });
            continue;
        }
        m = /^steps\.(\d+)\.(\w+)$/.exec(key);
        if (m) {
            const i = Number(m[1]);
            const step = form?.steps?.[i];
            const def = STEP_FIELDS.find(([f]) => f === m[2]) || [m[2], m[2], ''];
            issues.push({
                key, section: 'Stages', message,
                where: `Stage ${two(i)} · ${step?.title?.trim() || 'Untitled stage'}`,
                field: def[1],
                target: step ? `ws-${def[2]}-${step.k}` : 'wp-steps',
                fallback: step ? `ws-card-${step.k}` : 'wp-steps',
                stepK: step?.k,
                order: [SECTIONS.indexOf('Stages'), i, STEP_FIELDS.indexOf(def)],
            });
            continue;
        }
        m = /^registration\.fields\.(\d+)\.(\w+)$/.exec(key);
        if (m) {
            const i = Number(m[1]);
            const q = form?.registration?.fields?.[i];
            const def = QUESTION_FIELDS.find(([f]) => f === m[2]) || [m[2], m[2], ''];
            issues.push({
                key, section: 'Registration form', message,
                where: `Question ${i + 1} · ${q?.label?.trim() || 'Untitled question'}`,
                field: def[1],
                target: q ? `wf-${def[2]}-${q.k}` : 'wr-questions',
                fallback: q ? `wf-card-${q.k}` : 'wr-questions',
                questionK: q?.k,
                order: [SECTIONS.indexOf('Registration form'), 100 + i, QUESTION_FIELDS.indexOf(def)],
            });
            continue;
        }
        // Anything not mapped above still shows, at the end of its section.
        issues.push({ key, section: 'Process details', where: '', field: key, message, target: 'wp-name', fallback: 'wp-name', order: [0, 999, 0] });
    }
    const cmp = (a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2];
    return issues.sort(cmp);
}

/** Opens what an issue sits in (via the callbacks), then scrolls to, focuses and flashes its field. */
export function jumpToIssue(issue, { openStep, openQuestion }) {
    if (issue.stepK) openStep(issue.stepK);
    if (issue.questionK) openQuestion(issue.questionK);
    // After React has rendered the stage / question open.
    window.setTimeout(() => {
        const el = document.getElementById(issue.target) || document.getElementById(issue.fallback);
        if (!el) return;
        const box = el.closest('.ann-field') || el;
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusable = el.matches('input, textarea, select') ? el : el.querySelector('input, textarea, select, button');
        focusable?.focus({ preventScroll: true });
        box.classList.remove('web-flash');
        void box.offsetWidth; // restart the animation if it is already flashing
        box.classList.add('web-flash');
        window.setTimeout(() => box.classList.remove('web-flash'), 1800);
    }, 90);
}

/** The list at the top of the form. `fixed` → every problem found earlier is now fixed. */
export function IssueSummary({ issues, fixed, onJump }) {
    if (!issues.length) {
        if (!fixed) return null;
        return (
            <div className="web-issues is-fixed" id="wp-issues" role="status">
                <div className="web-issues-head">
                    <IconCheckCircle />
                    <div>
                        <strong>Everything is fixed</strong>
                        <span>Click “Save Changes” to put it on the website.</span>
                    </div>
                </div>
            </div>
        );
    }
    const groups = SECTIONS
        .map((section) => ({ section, items: issues.filter((x) => x.section === section) }))
        .filter((g) => g.items.length);
    return (
        <div className="web-issues" id="wp-issues" role="alert">
            <div className="web-issues-head">
                <IconAlert />
                <div>
                    <strong>{issues.length === 1 ? '1 thing to fix before saving' : `${issues.length} things to fix before saving`}</strong>
                    <span>Click any line to jump straight to it — the field is outlined in red. This list updates as you fix them.</span>
                </div>
            </div>
            {groups.map((g) => (
                <div key={g.section} className="web-issues-group">
                    <h5>{g.section}<span>{g.items.length}</span></h5>
                    <ul>
                        {g.items.map((it) => (
                            <li key={it.key}>
                                <button type="button" onClick={() => onJump(it)}>
                                    <span className="web-issues-place">
                                        {it.where && <span className="web-issues-where">{it.where}</span>}
                                        <span className="web-issues-field">{it.field}</span>
                                    </span>
                                    <span className="web-issues-msg">{it.message}</span>
                                    <span className="web-issues-go" aria-hidden="true">Fix →</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
    );
}
