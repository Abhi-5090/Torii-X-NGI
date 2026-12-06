'use client';

import { useMemo, useRef, useState } from 'react';
import {
    COURSE_LIMITS, validateCourse, accentOf, parseModuleRows, parsePastedRows, MODULE_SHEET_COLUMNS,
} from '../../../../lib/catalog-schema';
import { CATALOG_ICON_KEYS, CatalogIcon } from '../../catalog-icons';
import { useAdmin } from '../admin-context';
import { IconCheckCircle, IconAlert, IconEye, IconEyeOff, IconDownload, IconUpload } from '../../dashboard/dashboard-icons';
import {
    IconPlus, IconX, IconPencil, OrderArrows, Toggle, AccentField, PictureField, IconField, TagsField, LinesField,
    DeleteButton, moveItem, fieldError, linesToList, listToLines,
} from './catalog-fields';

// Admin → Programs & Courses → Courses: each course is one syllabus (what the
// "Explore Syllabus" modal shows) plus its card in "Courses We Offer".
//
// The section titles on the website ("Key Learning Outcomes", "The Path to
// Placement-Ready", "Modules & Topics") and the counts (modules, topics,
// milestones, "Module 1…") are fixed or worked out automatically — only the
// content is entered here. The whole syllabus can also round-trip through the
// Excel template (download → edit → import).

const L = COURSE_LIMITS;

const IconBook = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
    </svg>
);

let rowKey = 0;
const nextKey = () => { rowKey += 1; return `r${rowKey}`; };

const emptyNode = () => ({ k: nextKey(), image: null, label: '', caption: '', tags: [], fit: 'cover', destination: false });
const emptyModule = () => ({ k: nextKey(), title: '', duration: '', topicsText: '' });

const EMPTY = {
    title: '', level: '', prerequisites: '', overview: '',
    outcomesText: '',
    journey: [],
    modules: [],
    card: {
        show: true, title: '', categoryLabel: '', programKey: '', programLabel: '', yearLabel: '',
        description: '', highlightsText: '', tags: [], icon: { type: 'builtin', key: 'code' }, accent: 'coral', featured: false,
    },
};

/** Stored course -> form state (lists become one-per-line text). */
function toForm(c) {
    return {
        title: c.title, level: c.level, prerequisites: c.prerequisites, overview: c.overview,
        outcomesText: listToLines(c.outcomes),
        journey: (c.journey || []).map((n) => ({ k: nextKey(), image: n.image, label: n.label, caption: n.caption || '', tags: n.tags || [], fit: n.fit || 'cover', destination: Boolean(n.destination) })),
        modules: (c.modules || []).map((m) => ({ k: nextKey(), title: m.title, duration: m.duration || '', topicsText: listToLines(m.topics) })),
        card: {
            show: Boolean(c.card?.show), title: c.card?.title || '', categoryLabel: c.card?.categoryLabel || '',
            programKey: c.card?.programKey || '', programLabel: c.card?.programLabel || '', yearLabel: c.card?.yearLabel || '',
            description: c.card?.description || '', highlightsText: listToLines(c.card?.highlights), tags: c.card?.tags || [],
            icon: c.card?.icon || { type: 'builtin', key: 'code' }, accent: c.card?.accent || 'coral', featured: Boolean(c.card?.featured),
        },
    };
}

/** Form state -> the course the API validates. */
function toPayload(f) {
    return {
        title: f.title, level: f.level, prerequisites: f.prerequisites, overview: f.overview,
        outcomes: linesToList(f.outcomesText),
        journey: f.journey.map(({ k, ...n }) => n),
        modules: f.modules.map((m) => ({ title: m.title, duration: m.duration, topics: linesToList(m.topicsText) })),
        card: {
            ...f.card,
            highlights: linesToList(f.card.highlightsText),
            highlightsText: undefined,
        },
    };
}

const topicCount = (modules) => modules.reduce((s, m) => s + linesToList(m.topicsText).length, 0);

export default function CoursesManager({ courses, programs, onChanged }) {
    const { unauthorized } = useAdmin();
    const [view, setView] = useState('list');
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [banner, setBanner] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [order, setOrder] = useState(null);
    const [importing, setImporting] = useState(false);
    const [importNote, setImportNote] = useState(null); // { sheets, warnings }
    const [pasteOpen, setPasteOpen] = useState(false);
    const [pasteText, setPasteText] = useState('');
    const fileRef = useRef(null);

    const list = order || courses;
    const programByKey = useMemo(() => new Map(programs.map((p) => [p.key, p])), [programs]);
    const programsOf = (key) => programs.filter((p) => p.courseKeys.includes(key));

    const set = (patch) => setForm((f) => ({ ...f, ...patch }));
    const setCard = (patch) => setForm((f) => ({ ...f, card: { ...f.card, ...patch } }));
    const clearErr = (...keys) => setErrors((e) => {
        if (!keys.some((k) => e[k])) return e;
        const next = { ...e };
        keys.forEach((k) => { delete next[k]; });
        return next;
    });

    const startAdd = () => { setForm({ ...EMPTY, card: { ...EMPTY.card } }); setEditing(null); setErrors({}); setBanner(null); setImportNote(null); setPasteOpen(false); setView('form'); };
    const startEdit = (c) => {
        setForm(toForm(c)); setEditing(c); setErrors({}); setBanner(null); setImportNote(null); setPasteOpen(false); setView('form');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const cancel = () => { setEditing(null); setErrors({}); setView('list'); };

    // ---- Excel import: fills only what the file contains; nothing is saved
    // until Save is pressed.
    const importFile = async (file) => {
        if (fileRef.current) fileRef.current.value = '';
        if (!file) return;
        setImporting(true); setBanner(null); setImportNote(null);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await fetch('/api/admin/catalog/import', { method: 'POST', body: fd });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'That file could not be imported.');
            const c = json.course;
            setForm((f) => {
                const next = { ...f, card: { ...f.card } };
                ['title', 'level', 'prerequisites', 'overview'].forEach((k) => { if (k in c) next[k] = c[k]; });
                if (c.outcomes) next.outcomesText = listToLines(c.outcomes);
                if (c.modules) next.modules = c.modules.map((m) => ({ k: nextKey(), title: m.title, duration: m.duration || '', topicsText: listToLines(m.topics) }));
                // Roadmap logos can't travel in a sheet: keep the logo already
                // at the same step.
                if (c.journey) next.journey = c.journey.map((n, i) => ({ ...emptyNode(), ...n, image: f.journey[i]?.image || null }));
                if (c.card) {
                    if ('title' in c.card) next.card.title = c.card.title;
                    if ('categoryLabel' in c.card) next.card.categoryLabel = c.card.categoryLabel;
                    if ('description' in c.card) next.card.description = c.card.description;
                    if (c.card.highlights) next.card.highlightsText = listToLines(c.card.highlights);
                    if (c.card.tags) next.card.tags = c.card.tags;
                }
                return next;
            });
            setErrors({});
            setImportNote({ sheets: json.sheets, warnings: json.warnings || [] });
        } catch (e) {
            setBanner({ type: 'error', text: e.message });
        } finally {
            setImporting(false);
        }
    };

    const applyPaste = () => {
        const { modules, warnings } = parseModuleRows(parsePastedRows(pasteText));
        if (!modules.length) {
            setImportNote({ sheets: [], warnings: warnings.length ? warnings : ['No modules found. Copy the rows of the Modules sheet (Module No | Module Name | Tag | Topic), header row included.'] });
            return;
        }
        set({ modules: modules.map((m) => ({ k: nextKey(), title: m.title, duration: m.duration || '', topicsText: listToLines(m.topics) })) });
        clearErr('modules');
        setImportNote({ sheets: ['Pasted modules'], warnings });
        setPasteOpen(false); setPasteText('');
    };

    // ---- roadmap & modules editing
    const setNode = (i, patch) => { set({ journey: form.journey.map((n, j) => (j === i ? { ...n, ...patch } : n)) }); clearErr('journey'); };
    const setModule = (i, patch) => { set({ modules: form.modules.map((m, j) => (j === i ? { ...m, ...patch } : m)) }); clearErr('modules'); };

    const chooseProgram = (key) => {
        const p = programByKey.get(key);
        setCard({ programKey: key, ...(p ? { programLabel: p.name, yearLabel: p.year } : {}) });
        clearErr('card.programKey');
    };

    const submit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setBanner(null);
        const payload = toPayload(form);
        const { ok, errors: found, value } = validateCourse(payload, { iconKeys: CATALOG_ICON_KEYS, programKeys: programs.map((p) => p.key) });
        if (!ok) {
            setErrors(found);
            setBanner({ type: 'error', text: 'Please fix the highlighted fields.' });
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch(editing ? `/api/admin/catalog/courses/${editing.id}` : '/api/admin/catalog/courses', {
                method: editing ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(value),
            });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) {
                if (json?.errors) setErrors(json.errors);
                throw new Error(json?.message || 'Could not save the course.');
            }
            setBanner({
                type: 'success',
                text: editing
                    ? `Saved ${value.title}. The website shows it straight away.`
                    : `${value.title} is added${value.card.show ? ' at the end of “Courses We Offer”' : ' (its card is hidden)'}. To put it inside a programme, edit the programme in the Programs tab.`,
            });
            setEditing(null); setView('list');
            await onChanged();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (error) {
            setBanner({ type: 'error', text: error.message || 'Network error. Please try again.' });
        } finally {
            setSubmitting(false);
        }
    };

    const toggleShow = async (c) => {
        setBusyId(c.id); setBanner(null);
        try {
            const res = await fetch(`/api/admin/catalog/courses/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: c.card?.show ? 'hide' : 'show' }) });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) setBanner({ type: 'error', text: 'Could not update that course.' });
            await onChanged();
        } finally { setBusyId(null); }
    };

    const remove = async (c) => {
        const inside = programsOf(c.key).map((p) => p.name);
        const where = inside.length ? ` It will also be taken out of ${inside.join(', ')}.` : '';
        if (!window.confirm(`Delete “${c.title}” permanently?${where} This cannot be undone.`)) return;
        setBusyId(c.id); setBanner(null);
        try {
            const res = await fetch(`/api/admin/catalog/courses/${c.id}`, { method: 'DELETE' });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) setBanner({ type: 'error', text: json?.message || 'Could not delete that course.' });
            if (res.ok && editing?.id === c.id) cancel();
            await onChanged();
        } finally { setBusyId(null); }
    };

    const move = async (index, delta) => {
        const next = moveItem(list, index, delta);
        if (next === list) return;
        setOrder(next);
        try {
            const res = await fetch('/api/admin/catalog/courses/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: next.map((c) => c.id) }) });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) {
                const json = await res.json().catch(() => null);
                setBanner({ type: 'error', text: json?.message || 'Could not save the new order.' });
            }
            await onChanged();
        } finally { setOrder(null); }
    };

    const shownCount = courses.filter((c) => c.card?.show).length;
    const err = (k) => fieldError(errors, k);
    const tone = accentOf(form.card.accent);

    return (
        <div className="ann-mgr-panel is-page evm cat">
            <div className="ann-mgr-head">
                <div className="ann-mgr-head-title">
                    <span className="ann-mgr-head-icon"><IconBook /></span>
                    <div>
                        <h3>Courses</h3>
                        <p>Each course is a syllabus (overview, outcomes, roadmap, modules) and a card in “Courses We Offer”. Cards are shown in this order.</p>
                    </div>
                </div>
            </div>

            <div className="ann-mgr-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')}>
                    All Courses ({courses.length})
                </button>
                <button type="button" role="tab" aria-selected={view === 'form'} className={view === 'form' ? 'is-active' : ''} onClick={() => (editing ? setView('form') : startAdd())}>
                    {editing ? 'Edit Course' : 'Add Course'}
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
                                <span>Editing <strong>{editing.title}</strong></span>
                                <button type="button" className="ann-link-btn" onClick={cancel}>Cancel</button>
                            </div>
                        )}

                        {/* ---- Excel template */}
                        <div className="cat-import">
                            <div className="cat-import-text">
                                <strong>Fill the syllabus from Excel</strong>
                                <span>Download the template{editing ? ' (filled with this course)' : ''}, edit it, then import it. The form is filled in for you to check — nothing is published until you press Save.</span>
                            </div>
                            <div className="cat-import-actions">
                                <a className="dash-btn" href={`/api/admin/catalog/template${editing ? `?course=${encodeURIComponent(editing.key)}` : ''}`}>
                                    <IconDownload /> {editing ? 'Download this syllabus' : 'Download template'}
                                </a>
                                <button type="button" className="dash-btn dash-btn--primary" disabled={importing} onClick={() => fileRef.current?.click()}>
                                    <IconUpload /> {importing ? 'Reading…' : 'Import from Excel'}
                                </button>
                                <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => importFile(e.target.files?.[0])} />
                            </div>
                        </div>
                        {importNote && (
                            <div className={`ann-form-banner ${importNote.warnings.length ? 'error' : 'success'} cat-import-note`} role="status">
                                {importNote.warnings.length ? <IconAlert /> : <IconCheckCircle />}
                                <span>
                                    {importNote.sheets.length ? <>Filled from: <strong>{importNote.sheets.join(', ')}</strong>. Check the form, then press Save. </> : null}
                                    {importNote.warnings.length > 0 && <>Notes: {importNote.warnings.join(' · ')}</>}
                                </span>
                            </div>
                        )}

                        {/* ---- Overview */}
                        <section className="cat-section">
                            <h4 className="evm-section-title">Overview</h4>
                            <div className="ann-field">
                                <label htmlFor="cc-title">Course title <span className="req">*</span></label>
                                <input id="cc-title" type="text" maxLength={L.title.max} placeholder="e.g. AI Engineer" value={form.title} onChange={(e) => { set({ title: e.target.value }); clearErr('title'); }} />
                                {err('title')}
                            </div>
                            <div className="evm-row">
                                <div className="ann-field">
                                    <label htmlFor="cc-level">Level <span className="ann-optional">(optional)</span></label>
                                    <input id="cc-level" type="text" maxLength={L.level.max} placeholder="e.g. Beginner to Advanced" value={form.level} onChange={(e) => { set({ level: e.target.value }); clearErr('level'); }} />
                                    {err('level')}
                                </div>
                                <div className="ann-field">
                                    <label htmlFor="cc-pre">Prerequisites <span className="ann-optional">(optional)</span></label>
                                    <input id="cc-pre" type="text" maxLength={L.prerequisites.max} placeholder="e.g. Basic Programming Fundamentals" value={form.prerequisites} onChange={(e) => { set({ prerequisites: e.target.value }); clearErr('prerequisites'); }} />
                                    {err('prerequisites')}
                                </div>
                            </div>
                            <div className="ann-field">
                                <label htmlFor="cc-overview">
                                    Overview <span className="req">*</span>
                                    <span className="evm-count">{form.overview.length}/{L.overview.max}</span>
                                </label>
                                <textarea id="cc-overview" rows={3} maxLength={L.overview.max} placeholder="The lead paragraph under the course title." value={form.overview} onChange={(e) => { set({ overview: e.target.value }); clearErr('overview'); }} />
                                {err('overview')}
                            </div>
                        </section>

                        {/* ---- Outcomes */}
                        <section className="cat-section">
                            <h4 className="evm-section-title">Key Learning Outcomes</h4>
                            <LinesField id="cc-outcomes" label="Outcomes" value={form.outcomesText} max={L.outcomes.max} rows={6}
                                placeholder={'Explain how large language models are built, trained and prompted\nIntegrate AI models into applications through production-ready APIs'}
                                onChange={(v) => { set({ outcomesText: v }); clearErr('outcomes'); }} error={errors.outcomes} />
                        </section>

                        {/* ---- Roadmap */}
                        <section className="cat-section">
                            <h4 className="evm-section-title">
                                The Path to Placement-Ready
                                <span className="cat-section-note">{form.journey.length} {form.journey.length === 1 ? 'milestone' : 'milestones'} · top to bottom = start to finish · optional</span>
                            </h4>
                            {form.journey.length === 0 && <div className="ann-history-empty cat-empty-small">No roadmap. Add milestones (certificates, platforms, contests…) with the button below, or leave it empty to hide the section.</div>}
                            <div className="cat-nodes">
                                {form.journey.map((n, i) => (
                                    <div key={n.k} className={`cat-node ${n.destination ? 'is-destination' : ''}`}>
                                        <OrderArrows index={i} count={form.journey.length} label={n.label || `milestone ${i + 1}`} onMove={(d) => { set({ journey: moveItem(form.journey, i, d) }); }} />
                                        <PictureField compact label={`Milestone ${i + 1} logo`} value={n.image} onChange={(v) => setNode(i, { image: v })} onUnauthorized={unauthorized} />
                                        <div className="cat-node-fields">
                                            <div className="evm-row">
                                                <div className="ann-field">
                                                    <label htmlFor={`cc-n-${n.k}`}>Title</label>
                                                    <input id={`cc-n-${n.k}`} type="text" maxLength={L.journeyLabel.max} placeholder="e.g. HackerRank — C (5 Star)" value={n.label} onChange={(e) => setNode(i, { label: e.target.value })} />
                                                </div>
                                                <div className="ann-field">
                                                    <label htmlFor={`cc-nc-${n.k}`}>Caption <span className="ann-optional">(optional)</span></label>
                                                    <input id={`cc-nc-${n.k}`} type="text" maxLength={L.journeyCaption.max} placeholder="e.g. Topic-wise mastery" value={n.caption} onChange={(e) => setNode(i, { caption: e.target.value })} />
                                                </div>
                                            </div>
                                            <TagsField id={`cc-nt-${n.k}`} label="Tags" value={n.tags} max={L.journeyTags.max} maxLength={L.journeyTag.max} onChange={(v) => setNode(i, { tags: v })} placeholder="e.g. 5-Star C Badge — press Enter" />
                                            <div className="cat-node-flags">
                                                <label className="cat-check"><input type="checkbox" checked={n.fit === 'contain'} onChange={(e) => setNode(i, { fit: e.target.checked ? 'contain' : 'cover' })} /> Show the whole logo (for tall or odd-shaped badges)</label>
                                                <label className="cat-check"><input type="checkbox" checked={n.destination} onChange={(e) => setNode(i, { destination: e.target.checked })} /> Final milestone (highlighted)</label>
                                            </div>
                                        </div>
                                        <button type="button" className="evm-icon-btn is-danger cat-node-remove" onClick={() => set({ journey: form.journey.filter((_, j) => j !== i) })} aria-label={`Remove milestone ${i + 1}`} title="Remove milestone"><IconX /></button>
                                    </div>
                                ))}
                            </div>
                            {form.journey.length < L.journey.max && (
                                <button type="button" className="evm-add-row" onClick={() => set({ journey: [...form.journey, emptyNode()] })}><IconPlus /> Add milestone</button>
                            )}
                            {err('journey')}
                        </section>

                        {/* ---- Modules */}
                        <section className="cat-section">
                            <h4 className="evm-section-title">
                                Modules & Topics
                                <span className="cat-section-note">{form.modules.length} modules · {topicCount(form.modules)} topics — numbered automatically</span>
                            </h4>
                            <div className="cat-modules-tools">
                                <button type="button" className="dash-btn" onClick={() => setPasteOpen((v) => !v)}>{pasteOpen ? 'Close paste box' : 'Paste from Excel'}</button>
                                <span className="cat-help">Or use the Modules sheet of the template above.</span>
                            </div>
                            {pasteOpen && (
                                <div className="cat-paste">
                                    <label htmlFor="cc-paste">Copy the rows from Excel or Google Sheets (columns: {MODULE_SHEET_COLUMNS.join(' | ')}) and paste them here. This replaces the modules below.</label>
                                    <textarea id="cc-paste" rows={7} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={'Module No\tModule Name\tTag (optional)\tTopic\n1\tArrays & Matrices\t\tArray Basics & Traversal\n\t\t\tArray Manipulation\n2\tStrings\t\tString Basics'} />
                                    <div className="cat-paste-actions">
                                        <button type="button" className="dash-btn dash-btn--primary" disabled={!pasteText.trim()} onClick={applyPaste}>Replace modules</button>
                                    </div>
                                </div>
                            )}
                            {form.modules.length === 0 && <div className="ann-history-empty cat-empty-small">No modules yet — the syllabus shows “Coming soon”. Add them below, paste them, or import the template.</div>}
                            <div className="cat-modules">
                                {form.modules.map((m, i) => {
                                    const n = linesToList(m.topicsText).length;
                                    return (
                                        <div key={m.k} className="cat-module">
                                            <OrderArrows index={i} count={form.modules.length} label={m.title || `module ${i + 1}`} onMove={(d) => set({ modules: moveItem(form.modules, i, d) })} />
                                            <div className="cat-module-fields">
                                                <div className="cat-module-head">
                                                    <span className="cat-module-num">Module {i + 1}</span>
                                                    <span className="cat-module-count">{n} {n === 1 ? 'topic' : 'topics'}</span>
                                                </div>
                                                <div className="evm-row cat-module-row">
                                                    <div className="ann-field">
                                                        <label htmlFor={`cc-m-${m.k}`}>Module name</label>
                                                        <input id={`cc-m-${m.k}`} type="text" maxLength={L.moduleTitle.max} placeholder="e.g. Arrays & Matrices" value={m.title} onChange={(e) => setModule(i, { title: e.target.value })} />
                                                    </div>
                                                    <div className="ann-field">
                                                        <label htmlFor={`cc-mt-${m.k}`}>Tag <span className="ann-optional">(optional)</span></label>
                                                        <input id={`cc-mt-${m.k}`} type="text" maxLength={L.moduleTag.max} placeholder="e.g. Core" value={m.duration} onChange={(e) => setModule(i, { duration: e.target.value })} />
                                                    </div>
                                                </div>
                                                <div className="ann-field">
                                                    <label htmlFor={`cc-mp-${m.k}`}>Topics <span className="ann-optional">(one per line)</span></label>
                                                    <textarea id={`cc-mp-${m.k}`} rows={Math.min(Math.max(n + 1, 3), 10)} value={m.topicsText} placeholder={'Array Basics & Traversal\nArray Manipulation'} onChange={(e) => setModule(i, { topicsText: e.target.value })} />
                                                </div>
                                            </div>
                                            <button type="button" className="evm-icon-btn is-danger cat-node-remove" onClick={() => set({ modules: form.modules.filter((_, j) => j !== i) })} aria-label={`Remove module ${i + 1}`} title="Remove module"><IconX /></button>
                                        </div>
                                    );
                                })}
                            </div>
                            {form.modules.length < L.modules.max && (
                                <button type="button" className="evm-add-row" onClick={() => set({ modules: [...form.modules, emptyModule()] })}><IconPlus /> Add module</button>
                            )}
                            {err('modules')}
                            {editing?.hasContest && (
                                <p className="cat-help cat-gap-top">This course also has the weekly <strong>Contest Upsolving</strong> timeline. It is kept as it is — it isn’t edited here.</p>
                            )}
                        </section>

                        {/* ---- Card */}
                        <section className="cat-section">
                            <h4 className="evm-section-title">Card in “Courses We Offer”</h4>
                            <div className="cat-toggles cat-toggles--row">
                                <Toggle id="cc-show" checked={form.card.show} onChange={(v) => setCard({ show: v })} label="Show on the website" hint="Off keeps the course but hides its card." />
                                <Toggle id="cc-featured" checked={form.card.featured} onChange={(v) => setCard({ featured: v })} label="Featured" hint="A gently animated glow, for the newest course." />
                            </div>
                            <div className="cat-grid-2 cat-gap-top">
                                <div className="ann-field-stack">
                                    <div className="evm-row">
                                        <div className="ann-field">
                                            <label htmlFor="cc-cat">Category label <span className="req">*</span></label>
                                            <input id="cc-cat" type="text" maxLength={L.categoryLabel.max} placeholder="e.g. AI Engineering" value={form.card.categoryLabel} onChange={(e) => { setCard({ categoryLabel: e.target.value }); clearErr('card.categoryLabel'); }} />
                                            {err('card.categoryLabel')}
                                        </div>
                                        <div className="ann-field">
                                            <label htmlFor="cc-ctitle">Card title <span className="ann-optional">(if shorter)</span></label>
                                            <input id="cc-ctitle" type="text" maxLength={L.cardTitle.max} placeholder={form.title || 'Same as the course title'} value={form.card.title} onChange={(e) => { setCard({ title: e.target.value }); clearErr('card.title'); }} />
                                            {err('card.title')}
                                        </div>
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor="cc-prog">Programme <span className="ann-optional">(its syllabus opens inside this programme)</span></label>
                                        <select id="cc-prog" className="cat-select" value={form.card.programKey} onChange={(e) => chooseProgram(e.target.value)}>
                                            <option value="">None</option>
                                            {programs.map((p) => <option key={p.key} value={p.key}>{p.name}{p.year ? ` · ${p.year}` : ''}</option>)}
                                        </select>
                                        {err('card.programKey')}
                                    </div>
                                    <div className="evm-row">
                                        <div className="ann-field">
                                            <label htmlFor="cc-plabel">Programme label</label>
                                            <input id="cc-plabel" type="text" maxLength={L.programLabel.max} placeholder="e.g. AI Ready Program" value={form.card.programLabel} onChange={(e) => setCard({ programLabel: e.target.value })} />
                                            {err('card.programLabel')}
                                        </div>
                                        <div className="ann-field">
                                            <label htmlFor="cc-ylabel">Year label</label>
                                            <input id="cc-ylabel" type="text" maxLength={L.yearLabel.max} placeholder="e.g. 2nd Year" value={form.card.yearLabel} onChange={(e) => setCard({ yearLabel: e.target.value })} />
                                            {err('card.yearLabel')}
                                        </div>
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor="cc-cdesc">
                                            Card description <span className="req">*</span>
                                            <span className="evm-count">{form.card.description.length}/{L.cardDescription.max}</span>
                                        </label>
                                        <textarea id="cc-cdesc" rows={3} maxLength={L.cardDescription.max} value={form.card.description} placeholder="Two or three lines about the course." onChange={(e) => { setCard({ description: e.target.value }); clearErr('card.description'); }} />
                                        {err('card.description')}
                                    </div>
                                    <LinesField id="cc-hl" label="Highlights" value={form.card.highlightsText} max={L.highlights.max} rows={3}
                                        placeholder={'RAG pipelines grounded in your own data\nAutonomous and multi-agent systems'}
                                        onChange={(v) => { setCard({ highlightsText: v }); clearErr('card.highlights'); }} error={errors['card.highlights']} />
                                    <TagsField id="cc-tags" label="Keywords" value={form.card.tags} max={L.tags.max} maxLength={L.tag.max}
                                        onChange={(v) => { setCard({ tags: v }); clearErr('card.tags'); }} error={errors['card.tags']} placeholder="e.g. RAG Systems — press Enter" />
                                </div>
                                <div className="ann-field-stack">
                                    <AccentField value={form.card.accent} onChange={(v) => { setCard({ accent: v }); clearErr('card.accent'); }} error={errors['card.accent']} />
                                    <IconField label="Card icon" value={form.card.icon} accent={form.card.accent} onChange={(v) => { setCard({ icon: v }); clearErr('card.icon'); }} error={errors['card.icon']} onUnauthorized={unauthorized} />
                                    <div className="cat-card-preview" style={{ '--card-accent': tone.color, '--card-accent-bg': tone.bg }}>
                                        <span className="cat-card-preview-pill">{form.card.categoryLabel || 'Category'}</span>
                                        <div className="cat-card-preview-head">
                                            <span className="cat-card-preview-icon" style={{ background: tone.gradient }}><CatalogIcon icon={form.card.icon} size={24} strokeWidth={2.2} /></span>
                                            <span>
                                                <small>{[form.card.programLabel, form.card.yearLabel].filter(Boolean).join(' • ') || 'Programme • Year'}</small>
                                                <strong>{form.card.title || form.title || 'Course title'}</strong>
                                            </span>
                                        </div>
                                        <span className="cat-card-preview-meta">{form.modules.length ? `${form.modules.length} Module${form.modules.length === 1 ? '' : 's'}` : 'Syllabus coming soon'}</span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <div className="ann-form-footer evm-footer">
                            <span className="ann-form-hint">{editing ? 'Changes show on the website as soon as they are saved.' : 'Add the course here, then put it inside a programme from the Programs tab.'}</span>
                            {editing && <button type="button" className="dash-btn" onClick={cancel} disabled={submitting}>Cancel</button>}
                            <button type="submit" className="dash-btn dash-btn--primary" disabled={submitting}>
                                {submitting ? 'Saving…' : editing ? 'Save Changes' : 'Add Course'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="evm-list">
                        <div className="evm-list-head">
                            <p className="evm-help">{courses.length} {courses.length === 1 ? 'course' : 'courses'} · {shownCount} shown in “Courses We Offer”, in this order.</p>
                            <button type="button" className="dash-btn dash-btn--primary" onClick={startAdd}><IconPlus /> Add Course</button>
                        </div>
                        {courses.length === 0 ? (
                            <div className="ann-history-empty">No courses yet. Use “Add Course” to add the first one.</div>
                        ) : list.map((c, i) => {
                            const busy = busyId === c.id || order !== null;
                            const a = accentOf(c.card?.accent);
                            const inside = programsOf(c.key);
                            const topics = c.modules.reduce((s, m) => s + m.topics.length, 0);
                            return (
                                <div key={c.id} className={`evm-card cat-card ${c.card?.show ? '' : 'is-hidden'} ${editing?.id === c.id ? 'is-editing' : ''}`}>
                                    <OrderArrows index={i} count={list.length} label={c.title} disabled={busy} onMove={(d) => move(i, d)} />
                                    <span className="cat-card-icon" style={{ background: a.gradient }}><CatalogIcon icon={c.card?.icon} size={22} strokeWidth={2.2} /></span>
                                    <div className="evm-card-info">
                                        <div className="evm-card-top">
                                            <span className="ann-history-tier">{c.card?.categoryLabel || 'Course'}</span>
                                            {c.card?.show
                                                ? <span className="ann-history-live"><IconCheckCircle /> Card shown</span>
                                                : <span className="evm-card-hidden"><IconEyeOff /> Card hidden</span>}
                                        </div>
                                        <strong className="evm-card-title">{c.title}</strong>
                                        <span className="evm-card-meta">
                                            {c.modules.length} modules · {topics} topics{c.journey.length ? ` · ${c.journey.length} roadmap steps` : ''} · {inside.length ? `In ${inside.map((p) => p.name).join(', ')}` : 'Not in a programme'}
                                        </span>
                                    </div>
                                    <div className="evm-card-actions">
                                        <button type="button" className="dash-btn" disabled={busy} onClick={() => startEdit(c)}><IconPencil /> Edit</button>
                                        <button type="button" className="dash-btn" disabled={busy} onClick={() => toggleShow(c)} title={c.card?.show ? 'Hide the card' : 'Show the card'}>
                                            {c.card?.show ? <><IconEyeOff /> Hide</> : <><IconEye /> Show</>}
                                        </button>
                                        <DeleteButton disabled={busy} onClick={() => remove(c)} label={`Delete ${c.title}`} />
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
