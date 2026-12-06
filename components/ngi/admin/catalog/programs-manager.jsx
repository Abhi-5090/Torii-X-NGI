'use client';

import { useMemo, useState } from 'react';
import {
    PROGRAM_LIMITS, PROGRAM_STATUSES, validateProgram, accentOf,
} from '../../../../lib/catalog-schema';
import { CATALOG_ICON_KEYS, CatalogIcon } from '../../catalog-icons';
import { useAdmin } from '../admin-context';
import { IconCheckCircle, IconAlert, IconEye, IconEyeOff, IconLayers } from '../../dashboard/dashboard-icons';
import {
    IconPlus, IconX, IconPencil, OrderArrows, Toggle, AccentField, PictureField, IconField,
    DeleteButton, moveItem, fieldError,
} from './catalog-fields';

// Admin → Programs & Courses → Programs: the cards in "Programs We Offer".
// Every field maps onto the card or its syllabus modal; the registration
// status here is also what opens or closes the registration form (see
// PROGRAM_STATUSES in lib/catalog-schema.js).

const L = PROGRAM_LIMITS;

const EMPTY = {
    name: '', year: '', eligibilityNote: '', tagline: '', description: '', badge: '',
    accent: 'coral', icon: { type: 'builtin', key: 'code' }, banner: null,
    status: 'coming-soon', visible: true, registrationKey: '', whatWeOffer: false, courseKeys: [],
};

const STATUS_LABEL = Object.fromEntries(PROGRAM_STATUSES.map((s) => [s.key, s.label]));

export default function ProgramsManager({ programs, courses, intakes, onChanged }) {
    const { unauthorized } = useAdmin();
    const [view, setView] = useState('list');
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [banner, setBanner] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [order, setOrder] = useState(null); // optimistic order while saving
    const [addCourse, setAddCourse] = useState('');

    const list = order || programs;
    const courseByKey = useMemo(() => new Map(courses.map((c) => [c.key, c])), [courses]);
    const intakeByKey = useMemo(() => new Map(intakes.map((i) => [i.key, i])), [intakes]);

    const setField = (name, value) => {
        setForm((f) => ({ ...f, [name]: value }));
        setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
    };

    const startAdd = () => { setForm(EMPTY); setEditing(null); setErrors({}); setBanner(null); setView('form'); };
    const startEdit = (p) => {
        setForm({
            name: p.name, year: p.year, eligibilityNote: p.eligibilityNote, tagline: p.tagline, description: p.description,
            badge: p.badge, accent: p.accent, icon: p.icon, banner: p.banner, status: p.status, visible: p.visible,
            registrationKey: p.registrationKey, whatWeOffer: p.whatWeOffer, courseKeys: p.courseKeys,
        });
        setEditing(p); setErrors({}); setBanner(null); setView('form');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const cancel = () => { setEditing(null); setErrors({}); setView('list'); };

    const ctx = { iconKeys: CATALOG_ICON_KEYS, registrationKeys: intakes.map((i) => i.key), courseKeys: courses.map((c) => c.key) };

    const submit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setBanner(null);
        const { ok, errors: found, value } = validateProgram(form, ctx);
        if (!ok) {
            setErrors(found);
            setBanner({ type: 'error', text: 'Please fix the highlighted fields.' });
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch(editing ? `/api/admin/catalog/programs/${editing.id}` : '/api/admin/catalog/programs', {
                method: editing ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(value),
            });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) {
                if (json?.errors) setErrors(json.errors);
                throw new Error(json?.message || 'Could not save the programme.');
            }
            setBanner({ type: 'success', text: editing ? `Saved ${value.name}. The website shows it straight away.` : `${value.name} is added at the end of the carousel.` });
            setEditing(null); setView('list');
            await onChanged();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (error) {
            setBanner({ type: 'error', text: error.message || 'Network error. Please try again.' });
        } finally {
            setSubmitting(false);
        }
    };

    const patch = async (p, body) => {
        setBusyId(p.id); setBanner(null);
        try {
            const res = await fetch(`/api/admin/catalog/programs/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) setBanner({ type: 'error', text: json?.message || 'Could not update that programme.' });
            await onChanged();
        } finally { setBusyId(null); }
    };

    const remove = async (p) => {
        if (!window.confirm(`Delete “${p.name}” permanently? Its card disappears from the website. Its courses are kept.`)) return;
        setBusyId(p.id); setBanner(null);
        try {
            const res = await fetch(`/api/admin/catalog/programs/${p.id}`, { method: 'DELETE' });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) setBanner({ type: 'error', text: 'Could not delete that programme.' });
            if (editing?.id === p.id) cancel();
            await onChanged();
        } finally { setBusyId(null); }
    };

    const move = async (index, delta) => {
        const next = moveItem(list, index, delta);
        if (next === list) return;
        setOrder(next);
        try {
            const res = await fetch('/api/admin/catalog/programs/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: next.map((p) => p.id) }) });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) {
                const json = await res.json().catch(() => null);
                setBanner({ type: 'error', text: json?.message || 'Could not save the new order.' });
            }
            await onChanged();
        } finally { setOrder(null); }
    };

    const freeCourses = courses.filter((c) => !form.courseKeys.includes(c.key));
    const liveCount = programs.filter((p) => p.visible).length;

    return (
        <div className="ann-mgr-panel is-page evm cat">
            <div className="ann-mgr-head">
                <div className="ann-mgr-head-title">
                    <span className="ann-mgr-head-icon"><IconLayers /></span>
                    <div>
                        <h3>Programs</h3>
                        <p>The cards in “Programs We Offer”, in carousel order. The status here also opens or closes registration for the linked intake.</p>
                    </div>
                </div>
            </div>

            <div className="ann-mgr-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')}>
                    All Programs ({programs.length})
                </button>
                <button type="button" role="tab" aria-selected={view === 'form'} className={view === 'form' ? 'is-active' : ''} onClick={() => (editing ? setView('form') : startAdd())}>
                    {editing ? 'Edit Program' : 'Add Program'}
                </button>
            </div>

            <div className="ann-mgr-body">
                {banner && (
                    <div className={`ann-form-banner ${banner.type}`} role="status">
                        {banner.type === 'success' ? <IconCheckCircle /> : <IconAlert />}
                        <span>{banner.text}</span>
                    </div>
                )}

                {view === 'form' ? (
                    <form className="ann-form evm-form cat-form" onSubmit={submit} noValidate>
                        {editing && (
                            <div className="evm-editing">
                                <IconPencil />
                                <span>Editing <strong>{editing.name}</strong></span>
                                <button type="button" className="ann-link-btn" onClick={cancel}>Cancel</button>
                            </div>
                        )}

                        <section className="cat-section">
                            <h4 className="evm-section-title">Card</h4>
                            <div className="cat-grid-2">
                                <div className="ann-field-stack">
                                    <div className="ann-field">
                                        <label htmlFor="cp-name">Programme name <span className="req">*</span></label>
                                        <input id="cp-name" type="text" maxLength={L.name.max} placeholder="e.g. AI Ready Program" value={form.name} onChange={(e) => setField('name', e.target.value)} />
                                        {fieldError(errors, 'name')}
                                    </div>
                                    <div className="evm-row">
                                        <div className="ann-field">
                                            <label htmlFor="cp-year">Year label <span className="ann-optional">(optional)</span></label>
                                            <input id="cp-year" type="text" maxLength={L.year.max} placeholder="e.g. 2nd Year" value={form.year} onChange={(e) => setField('year', e.target.value)} />
                                            {fieldError(errors, 'year')}
                                        </div>
                                        <div className="ann-field">
                                            <label htmlFor="cp-elig">Eligibility chip <span className="ann-optional">(optional)</span></label>
                                            <input id="cp-elig" type="text" maxLength={L.eligibilityNote.max} placeholder="e.g. Exclusive for Hostelers" value={form.eligibilityNote} onChange={(e) => setField('eligibilityNote', e.target.value)} />
                                            {fieldError(errors, 'eligibilityNote')}
                                        </div>
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor="cp-tagline">Tagline <span className="ann-optional">(optional)</span></label>
                                        <input id="cp-tagline" type="text" maxLength={L.tagline.max} placeholder="e.g. Industry-Ready Problem Solving & Development" value={form.tagline} onChange={(e) => setField('tagline', e.target.value)} />
                                        {fieldError(errors, 'tagline')}
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor="cp-desc">
                                            Description <span className="req">*</span>
                                            <span className="evm-count">{form.description.length}/{L.description.max}</span>
                                        </label>
                                        <textarea id="cp-desc" rows={3} maxLength={L.description.max} placeholder="Two lines on the card about what the programme covers." value={form.description} onChange={(e) => setField('description', e.target.value)} />
                                        {fieldError(errors, 'description')}
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor="cp-badge">Track badge <span className="ann-optional">(shown in the syllabus header)</span></label>
                                        <input id="cp-badge" type="text" maxLength={L.badge.max} placeholder="e.g. Career & Industry Track" value={form.badge} onChange={(e) => setField('badge', e.target.value)} />
                                        {fieldError(errors, 'badge')}
                                    </div>
                                </div>
                                <div className="ann-field-stack">
                                    <PictureField label="Banner" required kind="banner" shape="banner" value={form.banner} onChange={(v) => setField('banner', v)}
                                        error={errors.banner} onUnauthorized={unauthorized} help="The picture across the top of the card. Wide, about 2 : 1." />
                                    <AccentField value={form.accent} onChange={(v) => setField('accent', v)} error={errors.accent} />
                                    <IconField label="Syllabus header icon" value={form.icon} onChange={(v) => setField('icon', v)} accent={form.accent} error={errors.icon} onUnauthorized={unauthorized} />
                                </div>
                            </div>
                        </section>

                        <section className="cat-section">
                            <h4 className="evm-section-title">Registration & visibility</h4>
                            <div className="cat-status" role="radiogroup" aria-label="Registration status">
                                {PROGRAM_STATUSES.map((s) => (
                                    <button key={s.key} type="button" role="radio" aria-checked={form.status === s.key}
                                        className={`cat-status-card is-${s.key} ${form.status === s.key ? 'is-active' : ''}`} onClick={() => setField('status', s.key)}>
                                        <span className="cat-status-dot" aria-hidden="true" />
                                        <strong>{s.label}</strong>
                                        <span>{s.hint}</span>
                                    </button>
                                ))}
                            </div>
                            {fieldError(errors, 'status')}
                            <div className="cat-grid-2 cat-gap-top">
                                <div className="ann-field">
                                    <label htmlFor="cp-intake">Registration intake {form.status === 'open' && <span className="req">*</span>}</label>
                                    <select id="cp-intake" className="cat-select" value={form.registrationKey} onChange={(e) => setField('registrationKey', e.target.value)}>
                                        <option value="">None — this programme has no registration form</option>
                                        {intakes.map((i) => <option key={i.key} value={i.key}>{i.name} · {i.code} · {i.yearLabel}</option>)}
                                    </select>
                                    <span className="cat-help">The form the Register buttons open. The form’s questions are set per intake in code.</span>
                                    {fieldError(errors, 'registrationKey')}
                                </div>
                                <div className="ann-field-stack cat-toggles">
                                    <Toggle id="cp-visible" checked={form.visible} onChange={(v) => setField('visible', v)} label="Show on the website" hint="Off hides the card (and closes its registration)." />
                                    {/* VVITU's "What We Offer" gift toggle is left out: NGI's programme
                                        window has no What We Offer content. The field is kept (false). */}
                                </div>
                            </div>
                        </section>

                        <section className="cat-section">
                            <h4 className="evm-section-title">
                                Courses in this programme {form.status !== 'coming-soon' && <span className="req">*</span>}
                                <span className="cat-section-note">{form.courseKeys.length} · opened by “Explore Syllabus”, in this order</span>
                            </h4>
                            {form.courseKeys.length === 0 ? (
                                <div className="ann-history-empty cat-empty-small">No courses yet. Add one below.</div>
                            ) : (
                                <div className="cat-mini-list">
                                    {form.courseKeys.map((k, i) => {
                                        const c = courseByKey.get(k);
                                        return (
                                            <div key={k} className="cat-mini-row">
                                                <OrderArrows index={i} count={form.courseKeys.length} label={c?.title || k} onMove={(d) => setField('courseKeys', moveItem(form.courseKeys, i, d))} />
                                                <span className="cat-mini-icon" style={{ color: accentOf(c?.card?.accent).color, background: accentOf(c?.card?.accent).bg }}>
                                                    <CatalogIcon icon={c?.card?.icon} size={18} strokeWidth={2.2} />
                                                </span>
                                                <span className="cat-mini-text">
                                                    <strong>{c?.title || k}</strong>
                                                    <span>{c ? `${c.modules.length} modules · ${c.modules.reduce((s, m) => s + m.topics.length, 0)} topics` : 'Missing course'}</span>
                                                </span>
                                                <button type="button" className="evm-icon-btn is-danger" onClick={() => setField('courseKeys', form.courseKeys.filter((x) => x !== k))} aria-label={`Remove ${c?.title || k}`} title="Remove from programme"><IconX /></button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            {freeCourses.length > 0 && form.courseKeys.length < L.courses.max && (
                                <div className="cat-add-course">
                                    <select className="cat-select" value={addCourse} onChange={(e) => setAddCourse(e.target.value)} aria-label="Course to add">
                                        <option value="">Choose a course to add…</option>
                                        {freeCourses.map((c) => <option key={c.key} value={c.key}>{c.title}</option>)}
                                    </select>
                                    <button type="button" className="dash-btn" disabled={!addCourse} onClick={() => { setField('courseKeys', [...form.courseKeys, addCourse]); setAddCourse(''); }}>
                                        <IconPlus /> Add
                                    </button>
                                </div>
                            )}
                            <span className="cat-help">New syllabi are made in the Courses tab; they then appear in this list.</span>
                            {fieldError(errors, 'courseKeys')}
                        </section>

                        <div className="ann-form-footer evm-footer">
                            <span className="ann-form-hint">{editing ? 'Changes show on the website as soon as they are saved.' : 'New programmes are added at the end of the carousel.'}</span>
                            {editing && <button type="button" className="dash-btn" onClick={cancel} disabled={submitting}>Cancel</button>}
                            <button type="submit" className="dash-btn dash-btn--primary" disabled={submitting}>
                                {submitting ? 'Saving…' : editing ? 'Save Changes' : 'Add Program'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="evm-list">
                        <div className="evm-list-head">
                            <p className="evm-help">{programs.length} {programs.length === 1 ? 'programme' : 'programmes'} · {liveCount} shown on the website, in this order.</p>
                            <button type="button" className="dash-btn dash-btn--primary" onClick={startAdd}><IconPlus /> Add Program</button>
                        </div>
                        {programs.length === 0 ? (
                            <div className="ann-history-empty">No programmes yet. Use “Add Program” to add the first one.</div>
                        ) : list.map((p, i) => {
                            const busy = busyId === p.id || order !== null;
                            const intake = p.registrationKey ? intakeByKey.get(p.registrationKey) : null;
                            return (
                                <div key={p.id} className={`evm-card cat-card ${p.visible ? '' : 'is-hidden'} ${editing?.id === p.id ? 'is-editing' : ''}`}>
                                    <OrderArrows index={i} count={list.length} label={p.name} disabled={busy} onMove={(d) => move(i, d)} />
                                    <span className="cat-card-banner">{p.banner?.src && <img src={p.banner.src} alt="" loading="lazy" />}</span>
                                    <div className="evm-card-info">
                                        <div className="evm-card-top">
                                            <span className={`cat-status-pill is-${p.status}`}>{STATUS_LABEL[p.status]}</span>
                                            {p.visible
                                                ? <span className="ann-history-live"><IconCheckCircle /> Shown</span>
                                                : <span className="evm-card-hidden"><IconEyeOff /> Hidden</span>}
                                        </div>
                                        <strong className="evm-card-title">{p.name}</strong>
                                        <span className="evm-card-meta">
                                            {[p.year, `${p.courseKeys.length} ${p.courseKeys.length === 1 ? 'course' : 'courses'}`, intake ? `Form: ${intake.name}` : 'No registration form'].filter(Boolean).join(' · ')}
                                        </span>
                                    </div>
                                    <div className="evm-card-actions cat-card-actions">
                                        <select className="cat-select cat-select--sm" value={p.status} disabled={busy} onChange={(e) => patch(p, { status: e.target.value })} aria-label={`Status of ${p.name}`}>
                                            {PROGRAM_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                                        </select>
                                        <button type="button" className="dash-btn" disabled={busy} onClick={() => startEdit(p)}><IconPencil /> Edit</button>
                                        <button type="button" className="dash-btn" disabled={busy} onClick={() => patch(p, { action: p.visible ? 'hide' : 'show' })} title={p.visible ? 'Hide from the website' : 'Show on the website'}>
                                            {p.visible ? <><IconEyeOff /> Hide</> : <><IconEye /> Show</>}
                                        </button>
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
