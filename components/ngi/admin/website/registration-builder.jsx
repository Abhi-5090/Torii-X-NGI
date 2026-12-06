'use client';

import { useEffect, useState } from 'react';
import {
    FIELD_TYPES, CHOICE_TYPES, UNIQUE_TYPES, FORM_LIMITS, REG_STATUSES, REG_ACCESS, FILE_KINDS, FILE_MAX_MB, DEFAULT_FILE_MB, fileRuleText, defaultRegistrationFields, defaultEligibilityFields, formatClosesAt, formatOpensAt, opensAtDate, closesAtDate, registrationState,
} from '../../../../lib/process-form-schema';
import EligibilityPanel from './eligibility-panel';
import WhatsAppInvitePanel, { toFormWhatsapp, toPayloadWhatsapp } from './whatsapp-invite-panel';
import { IconPlus, IconX, OrderArrows, Toggle, TagsField, moveItem, fieldError } from '../catalog/catalog-fields';

// Admin → Website → Selection Process → a process → "Registration form".
// The admin decides whether students can register, until when, and exactly
// which questions the form asks. The form the student sees on the website is
// drawn from these fields (components/ngi/process-register-modal.jsx); the
// rules live in lib/process-form-schema.js.

const L = FORM_LIMITS;
let uid = 0;
const k = () => `f${++uid}`;

const TYPE_LABEL = Object.fromEntries(FIELD_TYPES.map((t) => [t.value, t.label]));

export const blankField = () => ({
    k: k(), id: '', label: '', type: 'text', required: true, placeholder: '', help: '', options: [], unique: false, min: '', max: '',
    accept: 'pdf', maxMB: DEFAULT_FILE_MB,
});

/** Stored field → form row (numbers as text so the inputs can be cleared). */
export const toFormField = (f) => ({
    ...blankField(), ...f, k: k(), options: f.options || [], min: f.min ?? '', max: f.max ?? '',
});

/** Stored registration (or none) → the builder's state. */
export const toFormRegistration = (reg) => ({
    enabled: reg?.enabled === true,
    access: reg?.access === 'eligibility' ? 'eligibility' : 'open',
    eligibility: reg?.eligibility?.listId ? {
        listId: reg.eligibility.listId,
        fileName: reg.eligibility.fileName || '',
        count: reg.eligibility.count || 0,
        columns: reg.eligibility.columns || [],
        usnColumn: reg.eligibility.usnColumn || '',
        nameColumn: reg.eligibility.nameColumn || '',
        branchColumn: reg.eligibility.branchColumn || '',
        showColumns: reg.eligibility.showColumns || [],
    } : null,
    // An "On hold" form whose opening time has passed is open now: show it as Open.
    status: reg?.status === 'closed' ? 'closed'
        : reg?.status === 'hold' && !(opensAtDate(reg.opensAt) && opensAtDate(reg.opensAt) <= new Date()) ? 'hold'
            : 'open',
    opensAt: reg?.opensAt || '',
    closesAt: reg?.closesAt || '',
    buttonLabel: reg?.buttonLabel || 'Register Now',
    successMessage: reg?.successMessage || '',
    whatsapp: toFormWhatsapp(reg?.whatsapp),
    fields: (reg?.fields || []).map(toFormField),
});

/** The builder's state → what the API validates. */
export const toPayloadRegistration = (r) => ({
    enabled: r.enabled,
    access: r.access,
    eligibility: r.access === 'eligibility' ? r.eligibility : null,
    status: r.status,
    opensAt: r.opensAt,
    closesAt: r.closesAt,
    buttonLabel: r.buttonLabel,
    successMessage: r.successMessage,
    whatsapp: toPayloadWhatsapp(r.whatsapp),
    fields: r.fields.map(({ k: _k, min, max, ...f }) => ({
        ...f,
        min: min === '' ? null : Number(min),
        max: max === '' ? null : Number(max),
    })),
});

export default function RegistrationBuilder({ value: reg, onChange, errors, registrations = 0, open: openProp, setOpen: setOpenProp }) {
    // Which questions are open. The process form passes its own state so its
    // list of problems can open a question before jumping to it.
    const [ownOpen, setOwnOpen] = useState(() => new Set());
    const open = openProp || ownOpen;
    const setOpen = setOpenProp || setOwnOpen;
    const set = (patch) => onChange({ ...reg, ...patch });
    const setField = (i, patch) => set({ fields: reg.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
    const toggleOpen = (key, force) => setOpen((o) => {
        const n = new Set(o);
        if (force === true || (force === undefined && !n.has(key))) n.add(key); else n.delete(key);
        return n;
    });
    const err = (name) => fieldError(errors, `registration.${name}`);
    const fieldHasError = (i) => Object.keys(errors || {}).some((e) => e.startsWith(`registration.fields.${i}.`));

    const addField = () => {
        const f = blankField();
        set({ fields: [...reg.fields, f] });
        toggleOpen(f.k, true);
    };

    const elig = reg.access === 'eligibility';
    const resetFields = () => {
        const what = elig ? 'mobile number, personal email, resume upload' : 'name, roll number, email, mobile, branch, passout year, CGPA, backlogs, resume upload';
        if (reg.fields.length && !window.confirm(`Replace every question with the default ${elig ? 'extra questions' : 'form'} (${what})?`)) return;
        set({ fields: (elig ? defaultEligibilityFields() : defaultRegistrationFields()).map(toFormField) });
        setOpen(new Set());
    };

    // Switching who can register: if the questions are still one default set,
    // swap them for the other (details like name and branch come from the list).
    const sameIds = (a, b) => a.length === b.length && a.every((f, i) => f.id === b[i].id);
    const setAccess = (access) => {
        if (access === reg.access) return;
        const patch = { access };
        if (access === 'eligibility' && sameIds(reg.fields, defaultRegistrationFields())) patch.fields = defaultEligibilityFields().map(toFormField);
        if (access === 'open' && (sameIds(reg.fields, defaultEligibilityFields()) || !reg.fields.length)) patch.fields = defaultRegistrationFields().map(toFormField);
        set(patch);
        setOpen(new Set());
    };

    // What the website shows right now (re-checked every 30 s while editing).
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const t = window.setInterval(() => setNow(new Date()), 30000);
        return () => window.clearInterval(t);
    }, []);
    const live = registrationState({ enabled: true, access: 'open', fields: [{}], status: reg.status, opensAt: reg.opensAt, closesAt: reg.closesAt }, now);
    const opensLabel = formatOpensAt(reg.opensAt);
    const closesLabel = formatClosesAt(reg.closesAt);
    const closesPast = closesAtDate(reg.closesAt) && closesAtDate(reg.closesAt) <= now;
    const opensFuture = opensAtDate(reg.opensAt) && opensAtDate(reg.opensAt) > now;

    // On hold → an opening time already past would open it at once: clear it.
    const setStatus = (status) => set({ status, ...(status === 'hold' && reg.opensAt && !opensFuture ? { opensAt: '' } : {}) });
    // Reopening: a closing time moved into the future turns a Closed form back to Open.
    const setClosesAt = (closesAt) => {
        const d = closesAtDate(closesAt);
        set({ closesAt, ...(d && d > now && reg.status === 'closed' ? { status: 'open' } : {}) });
    };

    const liveLine = (() => {
        if (live === 'open') return { kind: 'open', text: `Live now — students can register${closesLabel ? ` until ${closesLabel}` : ' until you switch it to Closed'}.` };
        if (live === 'hold') {
            return opensFuture
                ? { kind: 'hold', text: `On hold — the Register button shows a countdown and opens the form by itself on ${opensLabel}.` }
                : { kind: 'hold', text: 'On hold — the Register button tells students registrations open soon. Pick an opening time to show a countdown, or switch to Open.' };
        }
        if (reg.status !== 'closed' && closesPast) return { kind: 'closed', text: `Closed since ${closesLabel} — the Register button is hidden. To reopen, pick a later closing time.` };
        return { kind: 'closed', text: 'Closed — the Register button is hidden on the website. To reopen, switch to Open or pick a later closing time.' };
    })();

    return (
        <section className="cat-section" id="wr-section">
            <h4 className="evm-section-title">
                Registration form
                <span className="cat-section-note">
                    {reg.enabled
                        ? elig
                            ? `Eligible candidates only${reg.eligibility ? ` · ${reg.eligibility.count.toLocaleString('en-IN')} on the list` : ''} · ${reg.fields.length} extra question${reg.fields.length === 1 ? '' : 's'}`
                            : `Open registration · ${reg.fields.length} question${reg.fields.length === 1 ? '' : 's'} · the Register button opens this form on the website`
                        : 'Off — the website shows the process without a Register button'}
                </span>
            </h4>

            <div className="web-reg-top">
                <Toggle
                    id="wr-enabled"
                    checked={reg.enabled}
                    onChange={(v) => set({ enabled: v, ...(v && !reg.fields.length ? { fields: defaultRegistrationFields().map(toFormField) } : {}) })}
                    label="Students can register"
                    hint={registrations ? `${registrations} registered so far — turning this off hides the button, nothing is deleted.` : 'Shows a Register button on the cover and at the end of the stages.'}
                />
            </div>

            {reg.enabled && (
                <>
                    <div className="web-access" role="radiogroup" aria-label="Who can register" id="wr-access">
                        {REG_ACCESS.map((a) => (
                            <button key={a.value} type="button" role="radio" aria-checked={reg.access === a.value} className={`web-access-opt${reg.access === a.value ? ' is-active' : ''}`} onClick={() => setAccess(a.value)}>
                                <strong>{a.label}</strong>
                                <span>{a.hint}</span>
                            </button>
                        ))}
                        <i className={`web-access-thumb${elig ? ' is-right' : ''}`} aria-hidden="true" />
                    </div>

                    {elig && (
                        <EligibilityPanel
                            value={reg.eligibility}
                            onChange={(eligibility) => set({ eligibility })}
                            errors={errors}
                            registrations={registrations}
                        />
                    )}

                    <div className="web-sched" id="wr-sched">
                        <div className="ann-field">
                            <label>Registrations</label>
                            <div className="web-seg web-sched-seg" role="radiogroup" aria-label="Registrations">
                                {REG_STATUSES.map((s) => (
                                    <button key={s.value} type="button" role="radio" aria-checked={reg.status === s.value} className={`${reg.status === s.value ? 'is-active' : ''} is-${s.value}`} onClick={() => setStatus(s.value)}>
                                        <i aria-hidden="true" />{s.label}
                                    </button>
                                ))}
                            </div>
                            <span className="cat-help">
                                Open: students register · On hold: the button shows how long until it opens · Closed: no Register button at all.
                            </span>
                        </div>
                        <div className="web-sched-times">
                            <div className="ann-field">
                                <label htmlFor="wr-opens">Opens at <span className="ann-optional">(India time)</span></label>
                                <div className="web-reg-closes">
                                    <input id="wr-opens" type="datetime-local" value={reg.opensAt} onChange={(e) => set({ opensAt: e.target.value })} />
                                    {reg.opensAt && <button type="button" className="ann-link-btn" onClick={() => set({ opensAt: '' })}>Clear</button>}
                                </div>
                                <span className="cat-help">{opensFuture ? `Until then the form is on hold, with a countdown.` : reg.opensAt ? `Opened on ${opensLabel}.` : 'Empty: opens as soon as it is Open.'}</span>
                                {err('opensAt')}
                            </div>
                            <div className="ann-field">
                                <label htmlFor="wr-closes">Closes at <span className="ann-optional">(India time)</span></label>
                                <div className="web-reg-closes">
                                    <input id="wr-closes" type="datetime-local" value={reg.closesAt} onChange={(e) => setClosesAt(e.target.value)} />
                                    {reg.closesAt && <button type="button" className="ann-link-btn" onClick={() => set({ closesAt: '' })}>Clear</button>}
                                </div>
                                <span className="cat-help">{closesPast ? 'This time has passed — pick a later one to reopen.' : closesLabel ? `Closes by itself on ${closesLabel}; the button then disappears.` : 'Empty: stays open until you switch it to Closed.'}</span>
                                {err('closesAt')}
                            </div>
                        </div>
                        <div className={`web-sched-live is-${liveLine.kind}`} role="status" id="wr-sched-live">
                            <i aria-hidden="true" />
                            <span>{liveLine.text}</span>
                        </div>
                    </div>

                    <div className="web-reg-grid">
                        <div className="ann-field">
                            <label htmlFor="wr-button">Button text</label>
                            <input id="wr-button" type="text" maxLength={L.buttonLabel.max} placeholder="Register Now" value={reg.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} />
                            {err('buttonLabel')}
                        </div>
                        <div className="ann-field">
                            <label htmlFor="wr-success">Message after registering <span className="ann-optional">(optional)</span><span className="evm-count">{reg.successMessage.length}/{L.successMessage.max}</span></label>
                            <textarea id="wr-success" rows={2} maxLength={L.successMessage.max} placeholder="e.g. Watch your email for the Round 1 test link." value={reg.successMessage} onChange={(e) => set({ successMessage: e.target.value })} />
                            {err('successMessage')}
                        </div>
                    </div>

                    <WhatsAppInvitePanel
                        value={reg.whatsapp || toFormWhatsapp(null)}
                        onChange={(whatsapp) => set({ whatsapp })}
                        errors={errors}
                        eligibility={elig}
                    />

                    <div className="web-reg-fields-head">
                        {elig
                            ? <><strong>Extra questions <span className="ann-optional">(optional)</span></strong>
                                <span>Asked after the {reg.eligibility?.usnColumn || 'USN'} matches. Name, branch and the rest come from the list, so ask only what it does not have.</span></>
                            : <><strong>Questions <span className="req">*</span></strong>
                                <span>Asked in this order. Students see a ✱ on required ones.</span></>}
                        <div className="web-steps-tools">
                            {reg.fields.length > 1 && <button type="button" className="ann-link-btn" onClick={() => setOpen(new Set(reg.fields.map((f) => f.k)))}>Open all</button>}
                            {reg.fields.length > 1 && <button type="button" className="ann-link-btn" onClick={() => setOpen(new Set())}>Close all</button>}
                            <button type="button" className="ann-link-btn" onClick={resetFields}>Use default questions</button>
                        </div>
                    </div>

                    <div className="web-steps" id="wr-questions">
                        {reg.fields.map((f, i) => {
                            const isOpen = open.has(f.k);
                            const fe = (name) => err(`fields.${i}.${name}`);
                            const isChoice = CHOICE_TYPES.includes(f.type);
                            return (
                                <div key={f.k} id={`wf-card-${f.k}`} className={`web-step web-field ${isOpen ? 'is-open' : ''} ${fieldHasError(i) ? 'has-error' : ''}`}>
                                    <div className="web-step-head">
                                        <OrderArrows index={i} count={reg.fields.length} label={f.label || `question ${i + 1}`} onMove={(d) => set({ fields: moveItem(reg.fields, i, d) })} />
                                        <button type="button" className="web-step-toggle" onClick={() => toggleOpen(f.k)} aria-expanded={isOpen}>
                                            <span className="web-field-num">{i + 1}</span>
                                            <span className="web-step-title">
                                                <small>{TYPE_LABEL[f.type]}{f.type === 'file' ? ` · ${fileRuleText(f)}` : ''}{f.unique ? ' · one per student' : ''}</small>
                                                <strong>{f.label || 'Untitled question'}{f.required && <span className="web-field-req"> *</span>}</strong>
                                            </span>
                                            <span className="web-step-flags">
                                                {f.required ? <span className="cat-status-pill is-open">Required</span> : <span className="cat-status-pill is-syllabus">Optional</span>}
                                            </span>
                                            <span className="web-step-chevron" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                                        </button>
                                        <button type="button" className="evm-icon-btn is-danger" onClick={() => set({ fields: reg.fields.filter((_, j) => j !== i) })} aria-label={`Remove question ${i + 1}`} title="Remove question"><IconX /></button>
                                    </div>

                                    {isOpen && (
                                        <div className="web-step-body">
                                            <div className="evm-row">
                                                <div className="ann-field">
                                                    <label htmlFor={`wf-l-${f.k}`}>Question <span className="req">*</span></label>
                                                    <input id={`wf-l-${f.k}`} type="text" maxLength={L.label.max} placeholder="e.g. Roll Number" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} />
                                                    {fe('label')}
                                                </div>
                                                <div className="ann-field">
                                                    <label htmlFor={`wf-t-${f.k}`}>Answer type</label>
                                                    <select id={`wf-t-${f.k}`} className="cat-select" value={f.type} onChange={(e) => {
                                                        const type = e.target.value;
                                                        setField(i, {
                                                            type,
                                                            unique: UNIQUE_TYPES.includes(type) ? f.unique : false,
                                                            options: CHOICE_TYPES.includes(type) && !f.options.length ? ['Option 1', 'Option 2'] : f.options,
                                                        });
                                                    }}>
                                                        {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                                    </select>
                                                </div>
                                            </div>

                                            {isChoice && (
                                                <TagsField
                                                    id={`wf-o-${f.k}`}
                                                    label="Choices"
                                                    value={f.options}
                                                    max={L.options.max}
                                                    maxLength={L.option.max}
                                                    optional={false}
                                                    onChange={(v) => setField(i, { options: v })}
                                                    placeholder="Type a choice and press Enter"
                                                    error={errors?.[`registration.fields.${i}.options`]}
                                                />
                                            )}

                                            {f.type === 'file' && (
                                                <div className="evm-row">
                                                    <div className="ann-field">
                                                        <label htmlFor={`wf-fa-${f.k}`}>Allowed files</label>
                                                        <select id={`wf-fa-${f.k}`} className="cat-select" value={f.accept || 'pdf'} onChange={(e) => setField(i, { accept: e.target.value })}>
                                                            {FILE_KINDS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                                                        </select>
                                                        <span className="cat-help">Checked by the file’s contents, not just its name.</span>
                                                    </div>
                                                    <div className="ann-field">
                                                        <label htmlFor={`wf-fm-${f.k}`}>Largest file</label>
                                                        <select id={`wf-fm-${f.k}`} className="cat-select" value={f.maxMB || DEFAULT_FILE_MB} onChange={(e) => setField(i, { maxMB: Number(e.target.value) })}>
                                                            {FILE_MAX_MB.map((n) => <option key={n} value={n}>{n} MB</option>)}
                                                        </select>
                                                        <span className="cat-help">Open the file from Registrations, or from the link in the Excel.</span>
                                                    </div>
                                                </div>
                                            )}

                                            {f.type === 'number' && (
                                                <div className="evm-row">
                                                    <div className="ann-field">
                                                        <label htmlFor={`wf-min-${f.k}`}>Smallest allowed <span className="ann-optional">(optional)</span></label>
                                                        <input id={`wf-min-${f.k}`} type="number" step="any" value={f.min} onChange={(e) => setField(i, { min: e.target.value })} />
                                                    </div>
                                                    <div className="ann-field">
                                                        <label htmlFor={`wf-max-${f.k}`}>Largest allowed <span className="ann-optional">(optional)</span></label>
                                                        <input id={`wf-max-${f.k}`} type="number" step="any" value={f.max} onChange={(e) => setField(i, { max: e.target.value })} />
                                                        {fe('max')}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="evm-row">
                                                {!['radio', 'checkboxes', 'file'].includes(f.type) && (
                                                    <div className="ann-field">
                                                        <label htmlFor={`wf-p-${f.k}`}>Placeholder <span className="ann-optional">(grey hint inside the box)</span></label>
                                                        <input id={`wf-p-${f.k}`} type="text" maxLength={L.placeholder.max} placeholder={f.type === 'select' ? 'Choose…' : 'e.g. 1NC22CS001'} value={f.placeholder} onChange={(e) => setField(i, { placeholder: e.target.value })} />
                                                        {fe('placeholder')}
                                                    </div>
                                                )}
                                                <div className="ann-field">
                                                    <label htmlFor={`wf-h-${f.k}`}>Help text <span className="ann-optional">(small line under the box)</span></label>
                                                    <input id={`wf-h-${f.k}`} type="text" maxLength={L.help.max} value={f.help} onChange={(e) => setField(i, { help: e.target.value })} />
                                                    {fe('help')}
                                                </div>
                                            </div>

                                            <div className="cat-node-flags web-step-flags-row">
                                                <Toggle id={`wf-r-${f.k}`} checked={f.required} onChange={(v) => setField(i, { required: v })} label="Required" hint="The form can’t be sent without it." />
                                                {UNIQUE_TYPES.includes(f.type) && (
                                                    <Toggle id={`wf-u-${f.k}`} checked={f.unique} onChange={(v) => setField(i, { unique: v })} label="One registration per value" hint="Blocks a second registration with the same answer (e.g. roll number, email)." />
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    {reg.fields.length < L.fields.max && (
                        <button type="button" className="dash-btn web-add" onClick={addField}><IconPlus /> Add question</button>
                    )}
                    {err('fields')}
                </>
            )}
        </section>
    );
}
