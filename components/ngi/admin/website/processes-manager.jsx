'use client';

import { useEffect, useMemo, useState } from 'react';
import { PROCESS_LIMITS, BADGE_TONES, validateProcess, toSiteProcess } from '../../../../lib/site-schema';
import { SELECTION_ICONS, SELECTION_ICON_KEYS, SelectionIcon } from '../../selection-icons';
import { useAdmin } from '../admin-context';
import { IconCheckCircle, IconAlert, IconEye, IconEyeOff, IconFunnel, IconUsers } from '../../dashboard/dashboard-icons';
import {
    IconPlus, IconX, IconPencil, OrderArrows, Toggle, TagsField, DeleteButton, PictureField, moveItem, fieldError,
} from '../catalog/catalog-fields';
import { defaultRegistration, registrationState, formatClosesAt, formatOpensAt } from '../../../../lib/process-form-schema';
import RegistrationBuilder, { toFormRegistration, toPayloadRegistration } from './registration-builder';
import ProcessRegistrations from './process-registrations';
import { describeIssues, jumpToIssue, IssueSummary } from './process-issues';
import AttachmentsField from './attachments-field';
import StageResultsField from './stage-results-field';

// Admin → Website → Selection Process. Any number of processes (placement
// drives, programme intakes…); each has a 16:9 cover, an ordered list of
// stages and, optionally, its own registration form. On the site each process
// leads with its cover; two or more turn on a carousel (a pentagon for five),
// in this order. "Registrations" lists who signed up, with an Excel download.
//
// Stage numbers ("01"), funnel widths and the "N Stages · N Rounds · N Gates"
// counts are worked out from the stages themselves (toSiteProcess) — the admin
// never types them, so they can't go stale.

const L = PROCESS_LIMITS;
const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
let uid = 0;
const k = () => `s${++uid}`;

const blankStep = () => ({
    k: k(), id: '', title: '', kicker: '', icon: 'form', gate: '', accent: false, isFinal: false,
    badges: [], summary: '', chipsLabel: '', chips: [], note: '', channels: [], outcome: '',
    results: null, // { listId, fileName, count, columns, usnColumn, show, note } — the shortlist announced
});

const toFormStep = (s) => ({
    ...blankStep(),
    ...s,
    k: k(),
    badges: (s.badges || []).map((b) => ({ k: k(), label: b.label, value: b.value, tone: b.tone || '' })),
    chips: s.chips || [],
    channels: s.channels || [],
});

const EMPTY = { name: '', subtitle: '', intro: '', cover: null, attachments: [], visible: true, steps: [], registration: toFormRegistration(null) };

const toPayload = (f) => ({
    name: f.name, subtitle: f.subtitle, intro: f.intro, cover: f.cover, visible: f.visible,
    attachments: f.attachments.map(({ id, name, kind, pages, file }) => ({ id, name, kind, pages, file: file || null })),
    registration: toPayloadRegistration(f.registration),
    steps: f.steps.map(({ k: _k, badges, ...s }) => ({ ...s, badges: badges.map(({ label, value, tone }) => ({ label, value, tone })) })),
});

export default function ProcessesManager({ processes, onChanged }) {
    const { unauthorized } = useAdmin();
    const [view, setView] = useState('list');
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [open, setOpen] = useState(() => new Set());
    const [errors, setErrors] = useState({});
    const [banner, setBanner] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [order, setOrder] = useState(null);
    const [viewing, setViewing] = useState(null);
    // After the first Save that found problems, the form is re-checked on every
    // change, so the list at the top shrinks as things are fixed.
    const [attempted, setAttempted] = useState(false);
    const [qOpen, setQOpen] = useState(() => new Set());
    // "Save as Draft": when the open form was last kept as a draft (null = none).
    const [draftSavedAt, setDraftSavedAt] = useState(null);
    const [drafting, setDrafting] = useState(false);

    const list = order || processes;
    const live = processes.filter((p) => p.visible && !p.unpublished).length;

    const set = (patch) => setForm((f) => ({ ...f, ...patch }));
    const setStep = (i, patch) => setForm((f) => ({ ...f, steps: f.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
    const toggleOpen = (key, force) => setOpen((o) => {
        const n = new Set(o);
        if (force === true || (force === undefined && !n.has(key))) n.add(key); else n.delete(key);
        return n;
    });

    const startAdd = () => {
        const first = blankStep();
        setForm({ ...EMPTY, steps: [first], registration: toFormRegistration(defaultRegistration()) }); setOpen(new Set([first.k]));
        setEditing(null); setErrors({}); setBanner(null); setAttempted(false); setQOpen(new Set()); setView('form');
    };
    /** The form for a process as published, or — when one is saved — its draft. */
    const formFrom = (src) => ({
        name: src.name || '', subtitle: src.subtitle || '', intro: src.intro || '',
        attachments: (src.attachments || []).map((a) => ({ ...a, pages: a.pages || [], file: a.file || null })),
        cover: src.cover?.src ? { src: src.cover.src } : null, visible: src.visible !== false,
        steps: (src.steps || []).map(toFormStep),
        registration: toFormRegistration(src.registration),
    });

    const startEdit = (p) => {
        setForm(formFrom(p.draft?.form || p));
        setDraftSavedAt(p.draft ? (p.draft.savedAt || true) : null);
        setOpen(new Set()); setQOpen(new Set()); setEditing(p); setErrors({}); setBanner(null); setAttempted(false); setView('form');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const cancel = () => { setEditing(null); setErrors({}); setAttempted(false); setDraftSavedAt(null); setView('list'); };

    /**
     * Keep the form exactly as it is — nothing is checked and the website does
     * not change. A process never saved before is created as a hidden draft.
     */
    const saveDraft = async () => {
        if (drafting || submitting) return;
        setDrafting(true); setBanner(null);
        try {
            const res = await fetch(editing ? `/api/admin/site/processes/${editing.id}/draft` : '/api/admin/site/processes/draft', {
                method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(toPayload(form)),
            });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not save the draft.');
            if (!editing) setEditing({ id: json.id, name: form.name.trim() || 'Untitled draft', unpublished: true, registrations: 0 });
            setDraftSavedAt(json.savedAt || new Date().toISOString());
            setBanner({ type: 'success', text: 'Draft saved. Nothing on the website has changed — come back any time, and click “Save Changes” when it is ready to go live.' });
            await onChanged();
        } catch (e) {
            setBanner({ type: 'error', text: e.message || 'Network error. Please try again.' });
        } finally {
            setDrafting(false);
        }
    };

    /** Throw the draft away and go back to what the website shows (or remove a never-published one). */
    const discardDraft = async () => {
        if (!editing) return;
        const never = editing.unpublished;
        if (!window.confirm(never
            ? `Discard this draft? “${form.name || 'Untitled draft'}” was never published, so it will be removed.`
            : 'Discard the draft? The form goes back to what the website shows now.')) return;
        setDrafting(true); setBanner(null);
        try {
            const res = await fetch(`/api/admin/site/processes/${editing.id}/draft`, { method: 'DELETE' });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not discard the draft.');
            setDraftSavedAt(null); setErrors({}); setAttempted(false);
            if (json.removed) {
                setEditing(null); setView('list');
                setBanner({ type: 'success', text: 'Draft discarded.' });
            } else {
                setForm(formFrom(editing));
                setBanner({ type: 'success', text: 'Draft discarded — showing the published version.' });
            }
            await onChanged();
        } catch (e) {
            setBanner({ type: 'error', text: e.message || 'Network error. Please try again.' });
        } finally {
            setDrafting(false);
        }
    };

    useEffect(() => {
        if (!attempted || view !== 'form') return;
        setErrors(validateProcess(toPayload(form)).errors);
    }, [form, attempted]); // eslint-disable-line react-hooks/exhaustive-deps

    const issues = useMemo(() => (view === 'form' ? describeIssues(errors, form) : []), [errors, form, view]);
    const openStep = (key) => toggleOpen(key, true);
    const openQuestion = (key) => setQOpen((o) => new Set(o).add(key));
    const jump = (issue) => jumpToIssue(issue, { openStep, openQuestion });

    /** Open every stage and question that has a problem, then bring the list into view. */
    const showProblems = (found) => {
        setErrors(found);
        setAttempted(true);
        form.steps.forEach((s, i) => { if (Object.keys(found).some((e) => e.startsWith(`steps.${i}.`))) toggleOpen(s.k, true); });
        form.registration.fields.forEach((f, i) => { if (Object.keys(found).some((e) => e.startsWith(`registration.fields.${i}.`))) openQuestion(f.k); });
        window.setTimeout(() => document.getElementById('wp-issues')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    };

    const addStep = () => {
        const s = blankStep();
        set({ steps: [...form.steps, s] });
        toggleOpen(s.k, true);
    };

    const submit = async () => {
        if (submitting) return;
        setBanner(null);
        const payload = toPayload(form);
        const { ok, errors: found, value } = validateProcess(payload);
        if (!ok) {
            showProblems(found);
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch(editing ? `/api/admin/site/processes/${editing.id}` : '/api/admin/site/processes', {
                method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
            });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) {
                if (json?.errors && Object.keys(json.errors).length) { showProblems(json.errors); return; }
                throw new Error(json?.message || 'Could not save the process.');
            }
            setBanner({ type: 'success', text: editing && !editing.unpublished ? `Saved ${value.name}. The website shows it straight away.` : `${value.name} is published${value.visible ? ' and live on the website' : ' (hidden)'}.` });
            setEditing(null); setDraftSavedAt(null); setView('list');
            await onChanged();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (e) {
            setBanner({ type: 'error', text: e.message || 'Network error. Please try again.' });
        } finally {
            setSubmitting(false);
        }
    };

    const patch = async (p, action) => {
        setBusyId(p.id); setBanner(null);
        try {
            const res = await fetch(`/api/admin/site/processes/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) setBanner({ type: 'error', text: 'Could not update that process.' });
            await onChanged();
        } finally { setBusyId(null); }
    };

    const remove = async (p) => {
        const regs = p.registrations ? `\n\nIts ${p.registrations} registration${p.registrations === 1 ? '' : 's'} will be deleted too — download the Excel first if you need them.` : '';
        if (!window.confirm(`Delete “${p.name}” and all its stages permanently?${regs}`)) return;
        setBusyId(p.id); setBanner(null);
        try {
            const res = await fetch(`/api/admin/site/processes/${p.id}`, { method: 'DELETE' });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) setBanner({ type: 'error', text: 'Could not delete that process.' });
            if (editing?.id === p.id) cancel();
            await onChanged();
        } finally { setBusyId(null); }
    };

    const move = async (i, d) => {
        const next = moveItem(list, i, d);
        if (next === list) return;
        setOrder(next);
        try {
            const res = await fetch('/api/admin/site/processes/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: next.map((p) => p.id) }) });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) {
                const json = await res.json().catch(() => null);
                setBanner({ type: 'error', text: json?.message || 'Could not save the new order.' });
            }
            await onChanged();
        } finally { setOrder(null); }
    };

    // What the site will derive from the stages as they stand.
    const derived = toSiteProcess({ steps: form.steps.map((s) => ({ ...s, gate: s.gate.trim() })) });
    const err = (name) => fieldError(errors, name);

    return (
        <div className="ann-mgr-panel is-page evm cat">
            <div className="ann-mgr-head">
                <div className="ann-mgr-head-title">
                    <span className="ann-mgr-head-icon"><IconFunnel /></span>
                    <div>
                        <h3>Selection Process</h3>
                        <p>Each process is a cover picture, a list of stages and its own registration form. With two or more switched on, the site turns between their covers on a carousel, in this order.</p>
                    </div>
                </div>
            </div>

            <div className="ann-mgr-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'is-active' : ''} onClick={() => { setViewing(null); setView('list'); }}>
                    All Processes ({processes.length})
                </button>
                {viewing && (
                    <button type="button" role="tab" aria-selected={view === 'regs'} className={view === 'regs' ? 'is-active' : ''} onClick={() => setView('regs')}>
                        Registrations
                    </button>
                )}
                <button type="button" role="tab" aria-selected={view === 'form'} className={view === 'form' ? 'is-active' : ''} onClick={() => (editing ? setView('form') : startAdd())}>
                    {editing ? 'Edit Process' : 'Add Process'}
                </button>
            </div>

            <div className="ann-mgr-body">
                {view === 'form' && <IssueSummary issues={issues} fixed={attempted} onJump={jump} />}
                {banner && (
                    <div className={`ann-form-banner ${banner.type}`} role="status">
                        {banner.type === 'success' ? <IconCheckCircle /> : <IconAlert />}
                        <span>{banner.text}</span>
                    </div>
                )}

                {view === 'form' ? (
                    <div className="ann-form evm-form cat-form">
                        {editing && (
                            <div className="evm-editing">
                                <IconPencil />
                                <span>{editing.unpublished ? 'Draft' : 'Editing'} <strong>{form.name || editing.name}</strong></span>
                                <button type="button" className="ann-link-btn" onClick={cancel}>Cancel</button>
                            </div>
                        )}
                        {draftSavedAt && (
                            <div className="web-draft-note" role="status">
                                <span className="web-draft-dot" aria-hidden="true" />
                                <span>
                                    <strong>{editing?.unpublished ? 'Draft — not on the website yet.' : 'You are editing a saved draft.'}</strong>{' '}
                                    {typeof draftSavedAt === 'string' && <>Saved {savedLabel(draftSavedAt)}. </>}
                                    {editing?.unpublished ? '“Save Changes” publishes it.' : 'The website still shows the published version until you click “Save Changes”.'}
                                </span>
                                {editing && <button type="button" className="ann-link-btn" onClick={discardDraft} disabled={drafting || submitting}>Discard draft</button>}
                            </div>
                        )}

                        <section className="cat-section">
                            <h4 className="evm-section-title">Process</h4>
                            <div className="cat-grid-2">
                                <div className="ann-field-stack">
                                    <div className="ann-field">
                                        <label htmlFor="wp-name">Process name <span className="req">*</span> <span className="ann-optional">(on the cover, bottom left)</span></label>
                                        <input id="wp-name" type="text" maxLength={L.name.max} placeholder="e.g. AI Ready Engineers" value={form.name} onChange={(e) => set({ name: e.target.value })} />
                                        {err('name')}
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor="wp-sub">Subtitle <span className="ann-optional">(under the name)</span></label>
                                        <input id="wp-sub" type="text" maxLength={L.subtitle.max} placeholder="e.g. 2nd Year · 2029 Passouts" value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} />
                                        {err('subtitle')}
                                    </div>
                                </div>
                                <div className="ann-field-stack">
                                    <Toggle id="wp-visible" checked={form.visible} onChange={(v) => set({ visible: v })} label="Show on the website" hint="Off keeps it here without showing it." />
                                </div>
                            </div>
                        </section>

                        <section className="cat-section">
                            <h4 className="evm-section-title">
                                Cover image <span className="req">*</span>
                                <span className="cat-section-note">16:9 — the company or drive poster on top of the process (and its carousel face)</span>
                            </h4>
                            <div className="web-cover" id="wp-cover">
                                <PictureField
                                    label="Cover image (16:9)"
                                    kind="cover"
                                    shape="wide"
                                    value={form.cover}
                                    onChange={(v) => set({ cover: v })}
                                    error={errors.cover}
                                    onUnauthorized={unauthorized}
                                    help="Use the same banner template for every company — only the company logo changes. Any photo is cropped to 16:9 (1600 × 900) and shown as uploaded; the name, subtitle, attachments and Register button are placed on it for you."
                                />
                                <div className="web-cover-preview" aria-hidden="true">
                                    <span className="web-cover-preview-label">On the website</span>
                                    {/* A small copy of the website's cover (same positions, same proportions). */}
                                    <div className={`web-cover-face${form.cover?.src ? '' : ' is-blank'}`}>
                                        {form.cover?.src && <img src={form.cover.src} alt="" />}
                                        {form.attachments.length > 0 && (
                                            <span className="web-cover-face-files">
                                                {form.attachments.slice(0, 2).map((a) => <span key={a.id}>{a.name || 'Untitled'}</span>)}
                                                {form.attachments.length > 2 && <span>+{form.attachments.length - 2}</span>}
                                            </span>
                                        )}
                                        <span className="web-cover-face-bottom">
                                            <span className="web-cover-face-card">
                                                <strong>{form.name || 'Process name'}</strong>
                                                {form.subtitle && <small>{form.subtitle}</small>}
                                            </span>
                                            {/* Open or on hold: the button shows; closed: nothing. */}
                                            {form.registration.enabled && form.registration.status !== 'closed' && (
                                                <span className="web-cover-face-btn">{form.registration.buttonLabel || 'Register Now'} <b>→</b></span>
                                            )}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section className="cat-section">
                            <h4 className="evm-section-title">
                                Attachments <span className="ann-optional">(optional)</span>
                                <span className="cat-section-note">Flyers, photos and PDFs — a partner agreement, a brochure… Shown on the cover (top right); students click one to open it. A PDF with more pages turns like a book.</span>
                            </h4>
                            <AttachmentsField
                                value={form.attachments}
                                onChange={(v) => set({ attachments: v })}
                                errors={errors}
                                onUnauthorized={unauthorized}
                            />
                        </section>

                        <section className="cat-section" id="wp-steps">
                            <h4 className="evm-section-title">
                                Stages <span className="req">*</span>
                                <span className="cat-section-note">
                                    {n(derived.counts.stages, 'stage')} · {n(derived.counts.rounds, 'assessment round')} · {n(derived.counts.gates, 'shortlisting gate')} — numbered automatically, top to bottom
                                </span>
                            </h4>
                            {form.steps.length > 1 && (
                                <div className="web-steps-tools">
                                    <button type="button" className="ann-link-btn" onClick={() => setOpen(new Set(form.steps.map((s) => s.k)))}>Open all</button>
                                    <button type="button" className="ann-link-btn" onClick={() => setOpen(new Set())}>Close all</button>
                                </div>
                            )}
                            <div className="web-steps">
                                {form.steps.map((s, i) => {
                                    const isOpen = open.has(s.k);
                                    const hasError = Object.keys(errors).some((e) => e.startsWith(`steps.${i}.`));
                                    const f = (name) => err(`steps.${i}.${name}`);
                                    return (
                                        <div key={s.k} id={`ws-card-${s.k}`} className={`web-step ${isOpen ? 'is-open' : ''} ${hasError ? 'has-error' : ''}`}>
                                            {s.gate.trim() && <div className="web-step-gate">▼ Gate: {s.gate}</div>}
                                            <div className="web-step-head">
                                                <OrderArrows index={i} count={form.steps.length} label={s.title || `stage ${i + 1}`} onMove={(d) => set({ steps: moveItem(form.steps, i, d) })} />
                                                <button type="button" className="web-step-toggle" onClick={() => toggleOpen(s.k)} aria-expanded={isOpen}>
                                                    <span className={`web-step-icon ${s.accent ? 'is-accent' : ''} ${s.isFinal ? 'is-final' : ''}`}><SelectionIcon icon={s.icon} /></span>
                                                    <span className="web-step-title">
                                                        <small>Stage {String(i + 1).padStart(2, '0')}{s.kicker ? ` · ${s.kicker}` : ''}</small>
                                                        <strong>{s.title || 'Untitled stage'}</strong>
                                                    </span>
                                                    <span className="web-step-flags">
                                                        {s.accent && <span className="cat-status-pill is-open">Round</span>}
                                                        {s.isFinal && <span className="cat-status-pill is-coming-soon">Final</span>}
                                                        {s.results?.listId && <span className="cat-status-pill is-open web-step-results">Results · {s.results.count}</span>}
                                                        {(s.badges[0]?.value) && <span className="web-step-date">{s.badges[0].value}</span>}
                                                    </span>
                                                    <span className="web-step-chevron" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                                                </button>
                                                <button type="button" className="evm-icon-btn is-danger" disabled={form.steps.length === 1} onClick={() => set({ steps: form.steps.filter((_, j) => j !== i) })} aria-label={`Remove stage ${i + 1}`} title="Remove stage"><IconX /></button>
                                            </div>

                                            {isOpen && (
                                                <div className="web-step-body">
                                                    <div className="evm-row">
                                                        <div className="ann-field">
                                                            <label htmlFor={`ws-t-${s.k}`}>Stage title <span className="req">*</span></label>
                                                            <input id={`ws-t-${s.k}`} type="text" maxLength={L.stepTitle.max} placeholder="e.g. Round 1 — Online Coding Assessment" value={s.title} onChange={(e) => setStep(i, { title: e.target.value })} />
                                                            {f('title')}
                                                        </div>
                                                        <div className="ann-field">
                                                            <label htmlFor={`ws-k-${s.k}`}>Kicker <span className="ann-optional">(small line above)</span></label>
                                                            <input id={`ws-k-${s.k}`} type="text" maxLength={L.kicker.max} placeholder="e.g. First assessment" value={s.kicker} onChange={(e) => setStep(i, { kicker: e.target.value })} />
                                                            {f('kicker')}
                                                        </div>
                                                    </div>

                                                    <div className="ann-field">
                                                        <label>Icon</label>
                                                        <div className="cat-icons web-step-icons">
                                                            {SELECTION_ICON_KEYS.map((key) => (
                                                                <button key={key} type="button" className={`cat-icon ${s.icon === key ? 'is-active' : ''}`} onClick={() => setStep(i, { icon: key })} title={SELECTION_ICONS[key].label} aria-label={`${SELECTION_ICONS[key].label} icon`} aria-pressed={s.icon === key}>
                                                                    <SelectionIcon icon={key} />
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    <div className="cat-node-flags web-step-flags-row">
                                                        <Toggle id={`ws-a-${s.k}`} checked={s.accent} onChange={(v) => setStep(i, { accent: v })} label="Assessment round" hint="Highlighted, and counted in “Assessment Rounds”." />
                                                        <Toggle id={`ws-f-${s.k}`} checked={s.isFinal} onChange={(v) => setStep(i, { isFinal: v })} label="Final stage" hint="The finish-line look." />
                                                    </div>

                                                    <div className="ann-field">
                                                        <label htmlFor={`ws-g-${s.k}`}>Shortlisting gate <span className="ann-optional">(optional — a band above this stage; the funnel narrows here)</span></label>
                                                        <input id={`ws-g-${s.k}`} type="text" maxLength={L.gate.max} placeholder="e.g. Only Round 1 shortlisted students continue" value={s.gate} onChange={(e) => setStep(i, { gate: e.target.value })} />
                                                        {f('gate')}
                                                    </div>

                                                    <div className="ann-field" id={`ws-b-${s.k}`}>
                                                        <label>Details <span className="ann-optional">(date, mode, duration… — the first one shows on the cube list)</span><span className="evm-count">{s.badges.length}/{L.badges.max}</span></label>
                                                        <div className="web-rows">
                                                            {s.badges.map((b, j) => (
                                                                <div key={b.k} className="web-row web-row--badge">
                                                                    <OrderArrows index={j} count={s.badges.length} label={b.label || `detail ${j + 1}`} onMove={(d) => setStep(i, { badges: moveItem(s.badges, j, d) })} />
                                                                    <input type="text" aria-label="Label" maxLength={L.badgeLabel.max} placeholder="Label, e.g. Date" value={b.label} onChange={(e) => setStep(i, { badges: s.badges.map((x, q) => (q === j ? { ...x, label: e.target.value } : x)) })} />
                                                                    <input type="text" aria-label="Value" maxLength={L.badgeValue.max} placeholder="Value, e.g. Tue, 17 Nov 2026" value={b.value} onChange={(e) => setStep(i, { badges: s.badges.map((x, q) => (q === j ? { ...x, value: e.target.value } : x)) })} />
                                                                    <select className="cat-select" aria-label="Look" value={b.tone} onChange={(e) => setStep(i, { badges: s.badges.map((x, q) => (q === j ? { ...x, tone: e.target.value } : x)) })}>
                                                                        {BADGE_TONES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                                                    </select>
                                                                    <button type="button" className="evm-icon-btn is-danger" onClick={() => setStep(i, { badges: s.badges.filter((_, q) => q !== j) })} aria-label={`Remove detail ${j + 1}`} title="Remove"><IconX /></button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        {s.badges.length < L.badges.max && (
                                                            <button type="button" className="dash-btn web-add" onClick={() => setStep(i, { badges: [...s.badges, { k: k(), label: '', value: '', tone: '' }] })}><IconPlus /> Add detail</button>
                                                        )}
                                                        {f('badges')}
                                                    </div>

                                                    <div className="ann-field">
                                                        <label htmlFor={`ws-s-${s.k}`}>Description <span className="ann-optional">(optional)</span><span className="evm-count">{s.summary.length}/{L.summary.max}</span></label>
                                                        <textarea id={`ws-s-${s.k}`} rows={3} maxLength={L.summary.max} value={s.summary} onChange={(e) => setStep(i, { summary: e.target.value })} />
                                                        {f('summary')}
                                                    </div>

                                                    <div className="web-row-chips">
                                                        <div className="ann-field">
                                                            <label htmlFor={`ws-cl-${s.k}`}>Chips heading</label>
                                                            <input id={`ws-cl-${s.k}`} type="text" maxLength={L.chipsLabel.max} placeholder="e.g. Topics" value={s.chipsLabel} onChange={(e) => setStep(i, { chipsLabel: e.target.value })} />
                                                            {f('chipsLabel')}
                                                        </div>
                                                        <TagsField id={`ws-c-${s.k}`} label="Chips" value={s.chips} max={L.chips.max} maxLength={L.chip.max} onChange={(v) => setStep(i, { chips: v })} placeholder="e.g. Arrays — press Enter" error={errors[`steps.${i}.chips`]} />
                                                    </div>

                                                    <div className="ann-field">
                                                        <label htmlFor={`ws-n-${s.k}`}>Note <span className="ann-optional">(optional — an info box)</span><span className="evm-count">{s.note.length}/{L.note.max}</span></label>
                                                        <textarea id={`ws-n-${s.k}`} rows={2} maxLength={L.note.max} value={s.note} onChange={(e) => setStep(i, { note: e.target.value })} />
                                                        {f('note')}
                                                    </div>

                                                    <TagsField id={`ws-ch-${s.k}`} label="How students hear about it" value={s.channels} max={L.channels.max} maxLength={L.channel.max} onChange={(v) => setStep(i, { channels: v })} placeholder="e.g. Email, WhatsApp Community — press Enter" error={errors[`steps.${i}.channels`]} />

                                                    <div className="ann-field">
                                                        <label htmlFor={`ws-o-${s.k}`}>Outcome <span className="ann-optional">(optional — a green tick line)</span></label>
                                                        <input id={`ws-o-${s.k}`} type="text" maxLength={L.outcome.max} placeholder="e.g. Students who clear Round 1 are shortlisted for Round 2." value={s.outcome} onChange={(e) => setStep(i, { outcome: e.target.value })} />
                                                        {f('outcome')}
                                                    </div>

                                                    <StageResultsField
                                                        id={`ws-r-${s.k}`}
                                                        value={s.results}
                                                        onChange={(results) => setStep(i, { results })}
                                                        error={errors[`steps.${i}.results`]}
                                                        noteError={errors[`steps.${i}.resultsNote`]}
                                                        stageName={s.title}
                                                        isFinal={s.isFinal}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                            {form.steps.length < L.steps.max && (
                                <button type="button" className="dash-btn web-add" onClick={addStep}><IconPlus /> Add stage</button>
                            )}
                            {err('steps')}
                        </section>

                        <RegistrationBuilder
                            value={form.registration}
                            onChange={(registration) => set({ registration })}
                            errors={errors}
                            registrations={editing?.registrations || 0}
                            open={qOpen}
                            setOpen={setQOpen}
                        />

                        <div className="ann-form-footer evm-footer web-sticky-footer">
                            {issues.length > 0
                                ? (
                                    <button type="button" className="web-issues-pill" onClick={() => document.getElementById('wp-issues')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                                        <IconAlert /> {issues.length === 1 ? '1 thing to fix' : `${issues.length} things to fix`} — see the list
                                    </button>
                                )
                                : <span className="ann-form-hint">Save as Draft keeps your work without changing the website. Save Changes puts it live.</span>}
                            <button type="button" className="dash-btn" onClick={cancel} disabled={submitting || drafting}>Cancel</button>
                            <button type="button" className="dash-btn web-draft-btn" onClick={saveDraft} disabled={submitting || drafting} title="Keep this as a draft — the website does not change">
                                <IconDraft /> {drafting ? 'Saving draft…' : 'Save as Draft'}
                            </button>
                            <button type="button" className="dash-btn dash-btn--primary" disabled={submitting || drafting} onClick={submit}>
                                {submitting ? 'Saving…' : 'Save Changes'}
                            </button>
                        </div>
                    </div>
                ) : view === 'regs' && viewing ? (
                    <ProcessRegistrations process={viewing} onBack={() => { setViewing(null); setView('list'); onChanged(); }} />
                ) : (
                    <div className="evm-list">
                        <div className="evm-list-head">
                            <p className="evm-help">
                                {processes.length} {processes.length === 1 ? 'process' : 'processes'} · {live} shown on the website
                                {live > 1 ? ' — their covers turn on a carousel in this order.' : live === 1 ? '.' : ' — the section is hidden until one is switched on.'}
                            </p>
                            <button type="button" className="dash-btn dash-btn--primary" onClick={startAdd}><IconPlus /> Add Process</button>
                        </div>
                        {processes.length === 0 ? (
                            <div className="ann-history-empty">No selection processes. Use “Add Process” to build one, stage by stage.</div>
                        ) : list.map((p, i) => {
                            const busy = busyId === p.id || order !== null;
                            const d = toSiteProcess(p).counts;
                            return (
                                <div key={p.id || p.key} className={`evm-card cat-card ${p.visible ? '' : 'is-hidden'}`}>
                                    <OrderArrows index={i} count={list.length} label={p.name} disabled={busy} onMove={(delta) => move(i, delta)} />
                                    {p.cover?.src
                                        ? <span className="web-proc-cover" aria-hidden="true"><img src={p.cover.src} alt="" /><b>{String(i + 1).padStart(2, '0')}</b></span>
                                        : <span className="web-proc-square" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>}
                                    <div className="evm-card-info">
                                        <div className="evm-card-top">
                                            {p.attachments?.length > 0 && !p.unpublished && <span className="cat-status-pill is-open">{n(p.attachments.length, 'attachment')}</span>}
                                            {p.unpublished
                                                ? <span className="cat-status-pill is-coming-soon">Draft · not on the website</span>
                                                : p.visible
                                                    ? <span className="ann-history-live"><IconCheckCircle /> Shown</span>
                                                    : <span className="evm-card-hidden"><IconEyeOff /> Hidden</span>}
                                            {!p.unpublished && p.draft && <span className="cat-status-pill is-coming-soon">Unpublished changes</span>}
                                        </div>
                                        <strong className="evm-card-title">{p.name}</strong>
                                        <span className="evm-card-meta">{[p.subtitle, n(d.stages, 'stage'), d.rounds ? n(d.rounds, 'round') : null, d.gates ? n(d.gates, 'gate') : null].filter(Boolean).join(' · ')}</span>
                                        {p.unpublished
                                            ? <span className="web-reg-summary is-off">Draft saved {savedLabel(p.draft?.savedAt)} — open it to finish and publish.</span>
                                            : <RegSummary p={p} />}
                                    </div>
                                    <div className="evm-card-actions cat-card-actions">
                                        {p.id && (p.registration?.enabled || p.registrations > 0) && (
                                            <button type="button" className="dash-btn" disabled={busy} onClick={() => { setViewing(p); setBanner(null); setView('regs'); }}>
                                                <IconUsers /> Registrations{p.registrations ? ` (${p.registrations})` : ''}
                                            </button>
                                        )}
                                        <button type="button" className="dash-btn" disabled={busy} onClick={() => startEdit(p)}><IconPencil /> {p.unpublished || p.draft ? 'Continue draft' : 'Edit'}</button>
                                        {!p.unpublished && (
                                            <button type="button" className="dash-btn" disabled={busy} onClick={() => patch(p, p.visible ? 'hide' : 'show')} title={p.visible ? 'Hide from the website' : 'Show on the website'}>
                                                {p.visible ? <><IconEyeOff /> Hide</> : <><IconEye /> Show</>}
                                            </button>
                                        )}
                                        <DeleteButton disabled={busy} onClick={() => remove(p)} label={`Delete ${p.name}`} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

/** One line under a process in the list: is its form open, until when, how many signed up. */
function RegSummary({ p }) {
    const state = registrationState(p.registration);
    if (state === 'off') {
        return <span className="web-reg-summary is-off">{p.cover?.src ? 'No registration form' : 'No cover image yet · no registration form'}</span>;
    }
    const closes = formatClosesAt(p.registration.closesAt);
    const opens = formatOpensAt(p.registration.opensAt);
    return (
        <span className={`web-reg-summary is-${state}`}>
            <i aria-hidden="true" />
            {state === 'open' ? `Registrations open${closes ? ` · closes ${closes}` : ''}`
                : state === 'hold' ? `On hold${opens && new Date() < new Date(`${p.registration.opensAt}:00+05:30`) ? ` · opens ${opens}` : ' · opens when you switch it to Open'}`
                    : `Registrations closed · no Register button${closes && p.registration.status !== 'closed' ? ` (since ${closes})` : ''}`}
            {' · '}
            {p.registration.access === 'eligibility'
                ? `${p.registrations || 0} of ${(p.registration.eligibility?.count || 0).toLocaleString('en-IN')} eligible registered`
                : `${p.registrations || 0} registered`}
            {p.registration.whatsapp?.link && ` · WhatsApp ${p.registration.whatsapp.kind || 'group'} linked`}
            {!p.cover?.src && ' · needs a cover image'}
        </span>
    );
}

/** "today, 3:42 pm" / "12 Dec, 3:42 pm" in India time. */
function savedLabel(iso) {
    if (!iso || iso === true) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const opts = { timeZone: 'Asia/Kolkata' };
    const day = d.toLocaleDateString('en-IN', { ...opts, day: 'numeric', month: 'short' });
    const today = new Date().toLocaleDateString('en-IN', { ...opts, day: 'numeric', month: 'short' });
    const time = d.toLocaleTimeString('en-IN', { ...opts, hour: 'numeric', minute: '2-digit' });
    return `${day === today ? 'today' : day}, ${time}`;
}

const IconDraft = () => (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /><path d="M9 14h6M9 17h4" />
    </svg>
);
