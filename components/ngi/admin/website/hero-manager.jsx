'use client';

import { useMemo, useState } from 'react';
import { HERO_LIMITS, CTA_TARGETS, validateHero } from '../../../../lib/site-schema';
import { useAdmin } from '../admin-context';
import { IconCheckCircle, IconAlert, IconLandmark } from '../../dashboard/dashboard-icons';
import { IconPlus, IconX, OrderArrows, Toggle, PictureField, moveItem, fieldError } from '../catalog/catalog-fields';

// Admin → Website → Who We Are: the hero, edited as one document. Lists
// (phrases, buttons, stats, gallery slides) add with “+”, reorder with the
// arrows and remove with ×. Nothing is saved until “Save Who We Are”.

const L = HERO_LIMITS;
let uid = 0;
const k = () => `h${++uid}`;

const toForm = (hero) => ({
    lead: hero.lead,
    phrases: hero.phrases.map((text) => ({ k: k(), text })),
    paragraph: hero.paragraph,
    ctas: hero.ctas.map((c) => ({ k: k(), ...c })),
    stats: hero.stats.map((s) => ({ k: k(), ...s })),
    slides: hero.slides.map((s) => ({ k: k(), key: s.key, title: s.title, caption: s.caption || '', image: s.image ? { src: s.image.src } : null, visible: s.visible !== false })),
});

const toPayload = (f) => ({
    lead: f.lead,
    phrases: f.phrases.map((p) => p.text),
    paragraph: f.paragraph,
    ctas: f.ctas.map(({ label, target }) => ({ label, target })),
    stats: f.stats.map(({ value, label }) => ({ value, label })),
    slides: f.slides.map(({ key, title, caption, image, visible }) => ({ key, title, caption, image, visible })),
});

export default function HeroManager({ hero, hiddenSections, onChanged }) {
    const { unauthorized } = useAdmin();
    const [form, setForm] = useState(() => toForm(hero));
    const [errors, setErrors] = useState({});
    const [banner, setBanner] = useState(null);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);

    const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setDirty(true); };
    const setRow = (list, i, patch) => set({ [list]: form[list].map((r, j) => (j === i ? { ...r, ...patch } : r)) });
    const removeRow = (list, i) => set({ [list]: form[list].filter((_, j) => j !== i) });
    const moveRow = (list, i, d) => set({ [list]: moveItem(form[list], i, d) });

    const shownSlides = form.slides.filter((s) => s.visible).length;
    const hiddenTargets = useMemo(() => new Set(hiddenSections.map((s) => `#${s}`)), [hiddenSections]);

    const save = async () => {
        if (saving) return;
        setBanner(null);
        const payload = toPayload(form);
        const { ok, errors: found } = validateHero(payload);
        if (!ok) {
            setErrors(found);
            setBanner({ type: 'error', text: 'Please fix the highlighted fields.' });
            return;
        }
        setSaving(true);
        try {
            const res = await fetch('/api/admin/site/hero', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) {
                if (json?.errors) setErrors(json.errors);
                throw new Error(json?.message || 'Could not save Who We Are.');
            }
            setErrors({}); setDirty(false);
            setBanner({ type: 'success', text: 'Saved. The website shows the new Who We Are straight away.' });
            await onChanged();
        } catch (e) {
            setBanner({ type: 'error', text: e.message || 'Network error. Please try again.' });
        } finally {
            setSaving(false);
        }
    };

    const err = (name) => fieldError(errors, name);

    return (
        <div className="ann-mgr-panel is-page evm cat">
            <div className="ann-mgr-head">
                <div className="ann-mgr-head-title">
                    <span className="ann-mgr-head-icon"><IconLandmark /></span>
                    <div>
                        <h3>Who We Are</h3>
                        <p>The first thing on the home page: the headline with its rolling phrase, the paragraph, two buttons, the stats and the photo gallery.</p>
                    </div>
                </div>
            </div>

            <div className="ann-mgr-body">
                {banner && (
                    <div className={`ann-form-banner ${banner.type}`} role="status">
                        {banner.type === 'success' ? <IconCheckCircle /> : <IconAlert />}
                        <span>{banner.text}</span>
                    </div>
                )}

                <div className="ann-form evm-form cat-form">
                    {/* ── Headline ─────────────────────────────────────── */}
                    <section className="cat-section">
                        <h4 className="evm-section-title">Headline</h4>
                        <div className="web-hero-preview" aria-hidden="true">
                            <span>{form.lead || 'Your Gateway to'}</span>
                            <strong>{form.phrases[0]?.text || '…'}</strong>
                            {form.phrases.length > 1 && <em>then {form.phrases.slice(1).map((p) => p.text).filter(Boolean).join(' → ')} — one every 3 seconds</em>}
                        </div>
                        <div className="ann-field">
                            <label htmlFor="wh-lead">First line <span className="req">*</span></label>
                            <input id="wh-lead" type="text" maxLength={L.lead.max} placeholder="e.g. Your Gateway to" value={form.lead} onChange={(e) => set({ lead: e.target.value })} />
                            {err('lead')}
                        </div>
                        <div className="ann-field">
                            <label>
                                Highlighted phrases <span className="req">*</span>
                                <span className="ann-optional">(the coloured second line — one stays still, two or more roll in turn)</span>
                                <span className="evm-count">{form.phrases.length}/{L.phrases.max}</span>
                            </label>
                            <div className="web-rows">
                                {form.phrases.map((p, i) => (
                                    <div key={p.k} className="web-row">
                                        <OrderArrows index={i} count={form.phrases.length} label={p.text || `phrase ${i + 1}`} onMove={(d) => moveRow('phrases', i, d)} />
                                        <input type="text" aria-label={`Phrase ${i + 1}`} maxLength={L.phrase.max} placeholder="e.g. Tech Excellence" value={p.text} onChange={(e) => setRow('phrases', i, { text: e.target.value })} />
                                        <button type="button" className="evm-icon-btn is-danger" disabled={form.phrases.length === 1} onClick={() => removeRow('phrases', i)} aria-label={`Remove phrase ${i + 1}`} title="Remove"><IconX /></button>
                                    </div>
                                ))}
                            </div>
                            {form.phrases.length < L.phrases.max && (
                                <button type="button" className="dash-btn web-add" onClick={() => set({ phrases: [...form.phrases, { k: k(), text: '' }] })}><IconPlus /> Add phrase</button>
                            )}
                            {err('phrases')}
                        </div>
                        <div className="ann-field">
                            <label htmlFor="wh-para">
                                Paragraph <span className="req">*</span>
                                <span className="evm-count">{form.paragraph.length}/{L.paragraph.max}</span>
                            </label>
                            <textarea id="wh-para" rows={4} maxLength={L.paragraph.max} value={form.paragraph} onChange={(e) => set({ paragraph: e.target.value })} />
                            {err('paragraph')}
                        </div>
                    </section>

                    {/* ── Buttons ──────────────────────────────────────── */}
                    <section className="cat-section">
                        <h4 className="evm-section-title">
                            Buttons
                            <span className="cat-section-note">{form.ctas.length}/{L.ctas.max} · the first is the filled one · optional</span>
                        </h4>
                        <div className="web-rows">
                            {form.ctas.map((c, i) => (
                                <div key={c.k} className="web-row web-row--2">
                                    <OrderArrows index={i} count={form.ctas.length} label={c.label || `button ${i + 1}`} onMove={(d) => moveRow('ctas', i, d)} />
                                    <div className="ann-field">
                                        <label htmlFor={`wh-cl-${c.k}`}>Button text</label>
                                        <input id={`wh-cl-${c.k}`} type="text" maxLength={L.ctaLabel.max} placeholder="e.g. Explore Programs →" value={c.label} onChange={(e) => setRow('ctas', i, { label: e.target.value })} />
                                        {err(`ctas.${i}.label`)}
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor={`wh-ct-${c.k}`}>Goes to</label>
                                        <select id={`wh-ct-${c.k}`} className="cat-select" value={c.target} onChange={(e) => setRow('ctas', i, { target: e.target.value })}>
                                            {CTA_TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                        </select>
                                        {hiddenTargets.has(c.target) && <span className="cat-help web-warn">That section is hidden, so this button is not shown.</span>}
                                        {err(`ctas.${i}.target`)}
                                    </div>
                                    <button type="button" className="evm-icon-btn is-danger" onClick={() => removeRow('ctas', i)} aria-label={`Remove button ${i + 1}`} title="Remove"><IconX /></button>
                                </div>
                            ))}
                        </div>
                        {form.ctas.length < L.ctas.max && (
                            <button type="button" className="dash-btn web-add" onClick={() => set({ ctas: [...form.ctas, { k: k(), label: '', target: '#programs' }] })}><IconPlus /> Add button</button>
                        )}
                    </section>

                    {/* ── Stats ────────────────────────────────────────── */}
                    <section className="cat-section">
                        <h4 className="evm-section-title">
                            Stats
                            <span className="cat-section-note">{form.stats.length}/{L.stats.max} · under the buttons · optional</span>
                        </h4>
                        <div className="web-rows">
                            {form.stats.map((s, i) => (
                                <div key={s.k} className="web-row web-row--stat">
                                    <OrderArrows index={i} count={form.stats.length} label={s.label || `stat ${i + 1}`} onMove={(d) => moveRow('stats', i, d)} />
                                    <div className="ann-field">
                                        <label htmlFor={`wh-sv-${s.k}`}>Number</label>
                                        <input id={`wh-sv-${s.k}`} type="text" maxLength={L.statValue.max} placeholder="e.g. 5+" value={s.value} onChange={(e) => setRow('stats', i, { value: e.target.value })} />
                                        {err(`stats.${i}.value`)}
                                    </div>
                                    <div className="ann-field">
                                        <label htmlFor={`wh-sl-${s.k}`}>Label</label>
                                        <input id={`wh-sl-${s.k}`} type="text" maxLength={L.statLabel.max} placeholder="e.g. Flagship Programs" value={s.label} onChange={(e) => setRow('stats', i, { label: e.target.value })} />
                                        {err(`stats.${i}.label`)}
                                    </div>
                                    <button type="button" className="evm-icon-btn is-danger" onClick={() => removeRow('stats', i)} aria-label={`Remove stat ${i + 1}`} title="Remove"><IconX /></button>
                                </div>
                            ))}
                        </div>
                        {form.stats.length < L.stats.max && (
                            <button type="button" className="dash-btn web-add" onClick={() => set({ stats: [...form.stats, { k: k(), value: '', label: '' }] })}><IconPlus /> Add stat</button>
                        )}
                    </section>

                    {/* ── Gallery ──────────────────────────────────────── */}
                    <section className="cat-section">
                        <h4 className="evm-section-title">
                            Photo gallery
                            <span className="cat-section-note">{form.slides.length} slides · {shownSlides} shown · in this order</span>
                        </h4>
                        <span className="cat-help web-gap-bottom">Photos are shown 16 : 10 and cropped to fill, so keep the subject away from the edges. Switch a slide off to keep it here without showing it.</span>
                        <div className="cat-nodes">
                            {form.slides.map((s, i) => (
                                <div key={s.k} className={`cat-node web-slide ${s.visible ? '' : 'is-off'}`}>
                                    <OrderArrows index={i} count={form.slides.length} label={s.title || `slide ${i + 1}`} onMove={(d) => moveRow('slides', i, d)} />
                                    <div className="web-slide-photo">
                                        <PictureField label={`Slide ${i + 1} photo`} kind="banner" shape="banner" value={s.image} onChange={(v) => setRow('slides', i, { image: v })} error={errors[`slides.${i}.image`]} onUnauthorized={unauthorized} />
                                    </div>
                                    <div className="cat-node-fields">
                                        <div className="ann-field">
                                            <label htmlFor={`wh-st-${s.k}`}>Title <span className="req">*</span></label>
                                            <input id={`wh-st-${s.k}`} type="text" maxLength={L.slideTitle.max} placeholder="e.g. Prarambh Launch" value={s.title} onChange={(e) => setRow('slides', i, { title: e.target.value })} />
                                            {err(`slides.${i}.title`)}
                                        </div>
                                        <div className="ann-field">
                                            <label htmlFor={`wh-sc-${s.k}`}>Caption <span className="ann-optional">(optional)</span><span className="evm-count">{s.caption.length}/{L.slideCaption.max}</span></label>
                                            <textarea id={`wh-sc-${s.k}`} rows={2} maxLength={L.slideCaption.max} value={s.caption} onChange={(e) => setRow('slides', i, { caption: e.target.value })} />
                                            {err(`slides.${i}.caption`)}
                                        </div>
                                        <Toggle id={`wh-son-${s.k}`} checked={s.visible} onChange={(v) => setRow('slides', i, { visible: v })} label="Show this slide" hint={s.visible ? 'In the gallery.' : 'Kept here, not shown.'} />
                                    </div>
                                    <button type="button" className="evm-icon-btn is-danger cat-node-remove" onClick={() => removeRow('slides', i)} aria-label={`Remove slide ${i + 1}`} title="Remove slide"><IconX /></button>
                                </div>
                            ))}
                        </div>
                        {form.slides.length < L.slides.max && (
                            <button type="button" className="dash-btn web-add" onClick={() => set({ slides: [...form.slides, { k: k(), key: '', title: '', caption: '', image: null, visible: true }] })}><IconPlus /> Add slide</button>
                        )}
                        {err('slides')}
                    </section>

                    <div className="ann-form-footer evm-footer web-sticky-footer">
                        <span className="ann-form-hint">{dirty ? 'Unsaved changes.' : 'Everything here is live on the website.'}</span>
                        {dirty && <button type="button" className="dash-btn" disabled={saving} onClick={() => { setForm(toForm(hero)); setErrors({}); setDirty(false); setBanner(null); }}>Discard</button>}
                        <button type="button" className="dash-btn dash-btn--primary" disabled={saving || !dirty} onClick={save}>{saving ? 'Saving…' : 'Save Who We Are'}</button>
                    </div>
                </div>
            </div>
        </div>
    );
}
