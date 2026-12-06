'use client';

import { useRef, useState } from 'react';
import { CATALOG_ICONS, CATALOG_ICON_KEYS, CatalogIcon } from '../../catalog-icons';
import { ACCENTS, ACCENT_KEYS, accentOf } from '../../../../lib/catalog-schema';
import { IconUpload, IconTrash } from '../../dashboard/dashboard-icons';

// Form pieces shared by the Programs and Courses managers (Admin → Programs &
// Courses). Built on the announcement/events form styles (.ann-* / .evm-*);
// catalogue-only styles are .cat-* in _ngi-admin.scss.

export const IconPlus = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
export const IconX = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
);
export const IconPencil = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
);
const IconUp = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
);
const IconDown = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7" /></svg>
);

/** Text with one item per line <-> array (blank lines dropped). */
export const linesToList = (text) => String(text || '').split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
export const listToLines = (list) => (list || []).join('\n');

/** Move item `i` of `list` by `delta` (-1 up, +1 down); returns a new array. */
export function moveItem(list, i, delta) {
    const to = i + delta;
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[i], next[to]] = [next[to], next[i]];
    return next;
}

/** Up / number / down, for reordering a row. */
export function OrderArrows({ index, count, onMove, disabled, label = 'item' }) {
    return (
        <div className="tm-order cat-order">
            <button type="button" className="evm-icon-btn" disabled={disabled || index === 0} onClick={() => onMove(-1)} aria-label={`Move ${label} up`} title="Move up"><IconUp /></button>
            <span className="tm-order-num">{String(index + 1).padStart(2, '0')}</span>
            <button type="button" className="evm-icon-btn" disabled={disabled || index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${label} down`} title="Move down"><IconDown /></button>
        </div>
    );
}

export const fieldError = (errors, name) => errors?.[name] && <span className="ann-error">{errors[name]}</span>;

/** On/off switch with a label and a one-line hint. */
export function Toggle({ checked, onChange, label, hint, id }) {
    return (
        <label className={`cat-toggle ${checked ? 'is-on' : ''}`} htmlFor={id}>
            <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
            <span className="cat-toggle-track" aria-hidden="true"><span className="cat-toggle-thumb" /></span>
            <span className="cat-toggle-text">
                <strong>{label}</strong>
                {hint && <span>{hint}</span>}
            </span>
        </label>
    );
}

/** The four theme colours as swatches. */
export function AccentField({ value, onChange, error }) {
    return (
        <div className="ann-field">
            <label>Colour <span className="req">*</span></label>
            <div className="cat-accents" role="radiogroup" aria-label="Colour">
                {ACCENT_KEYS.map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={value === k} className={`cat-accent ${value === k ? 'is-active' : ''}`} onClick={() => onChange(k)}>
                        <span className="cat-accent-dot" style={{ background: ACCENTS[k].gradient }} />
                        <span>{ACCENTS[k].label}</span>
                    </button>
                ))}
            </div>
            {error && <span className="ann-error">{error}</span>}
        </div>
    );
}

// Uploads are shrunk in the browser only when they are too big for one request.
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const UPLOAD_LIMIT = 3.8 * 1024 * 1024;

async function shrink(file, edge = 2000) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/webp', 0.9));
}

/** Upload one picture; returns its site path. Throws with a readable message. */
export async function uploadPicture(file, kind, onUnauthorized) {
    if (!/^image\//.test(file.type)) throw new Error('Please choose an image (PNG, JPG, WEBP or SVG).');
    if (file.size > MAX_SOURCE_BYTES) throw new Error('That picture is too large.');
    const blob = file.size > UPLOAD_LIMIT && file.type !== 'image/svg+xml' ? await shrink(file) : file;
    const fd = new FormData();
    fd.append('image', blob, file.name || 'image.webp');
    fd.append('kind', kind);
    const res = await fetch('/api/admin/catalog/images', { method: 'POST', body: fd });
    if (res.status === 401) { onUnauthorized?.(); throw new Error('Your session has ended. Please sign in again.'); }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) throw new Error(json?.message || 'The picture could not be uploaded.');
    return json.src;
}

/** A picture slot: click or drop to upload, shows the current picture. */
export function PictureField({ label, value, onChange, kind = 'logo', shape = 'square', error, help, required, onUnauthorized, compact = false }) {
    const inputRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [drag, setDrag] = useState(false);
    const [problem, setProblem] = useState('');

    const pick = async (file) => {
        if (inputRef.current) inputRef.current.value = '';
        if (!file) return;
        setBusy(true); setProblem('');
        try {
            onChange({ src: await uploadPicture(file, kind, onUnauthorized) });
        } catch (e) {
            setProblem(e.message);
        }
        setBusy(false);
    };

    const slot = (
        <button
            type="button"
            className={`cat-picture is-${shape} ${value?.src ? 'has-picture' : ''} ${drag ? 'is-drag' : ''} ${error || problem ? 'has-error' : ''}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
            disabled={busy}
            aria-label={value?.src ? `Replace ${label}` : `Upload ${label}`}
        >
            {value?.src ? (
                <>
                    <img src={value.src} alt="" />
                    <span className="cat-picture-replace"><IconUpload /> {busy ? 'Uploading…' : 'Replace'}</span>
                </>
            ) : (
                <span className="cat-picture-empty">
                    <IconUpload />
                    <strong>{busy ? 'Uploading…' : compact ? 'Logo' : `Upload ${label.toLowerCase()}`}</strong>
                    {!compact && <span>Click or drop · PNG, JPG, WEBP, SVG</span>}
                </span>
            )}
        </button>
    );

    if (compact) {
        return (
            <div className="cat-picture-compact">
                {slot}
                <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
                {(problem || error) && <span className="ann-error">{problem || error}</span>}
            </div>
        );
    }
    return (
        <div className="ann-field">
            <label>{label} {required && <span className="req">*</span>}</label>
            {slot}
            <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
            {help && <span className="cat-help">{help}</span>}
            {(problem || error) && <span className="ann-error">{problem || error}</span>}
        </div>
    );
}

/** Pick a built-in line icon, or upload a logo. */
export function IconField({ label = 'Icon', value, onChange, accent, error, onUnauthorized, keys = CATALOG_ICON_KEYS }) {
    const inputRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    const tone = accentOf(accent);

    const pick = async (file) => {
        if (inputRef.current) inputRef.current.value = '';
        if (!file) return;
        setBusy(true); setProblem('');
        try {
            onChange({ type: 'image', src: await uploadPicture(file, 'logo', onUnauthorized) });
        } catch (e) {
            setProblem(e.message);
        }
        setBusy(false);
    };

    return (
        <div className="ann-field">
            <label>{label} <span className="req">*</span> <span className="ann-optional">(pick one, or upload a logo)</span></label>
            <div className="cat-icons" style={{ '--cat-tone': tone.color, '--cat-tone-bg': tone.bg }}>
                {keys.map((k) => {
                    const active = value?.type === 'builtin' && value.key === k;
                    return (
                        <button key={k} type="button" className={`cat-icon ${active ? 'is-active' : ''}`} onClick={() => onChange({ type: 'builtin', key: k })} title={CATALOG_ICONS[k].label} aria-label={`${CATALOG_ICONS[k].label} icon`} aria-pressed={active}>
                            <CatalogIcon icon={{ type: 'builtin', key: k }} size={22} strokeWidth={2} />
                        </button>
                    );
                })}
                <button type="button" className={`cat-icon is-upload ${value?.type === 'image' ? 'is-active' : ''}`} onClick={() => inputRef.current?.click()} disabled={busy} title="Upload a logo" aria-label="Upload a logo">
                    {value?.type === 'image' ? <img src={value.src} alt="" /> : <IconUpload />}
                </button>
            </div>
            <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
            <span className="cat-help">{busy ? 'Uploading the logo…' : value?.type === 'image' ? 'Using your uploaded logo — click the last tile to replace it.' : 'The last tile uploads your own logo (a square, transparent PNG or SVG works best).'}</span>
            {(problem || error) && <span className="ann-error">{problem || error}</span>}
        </div>
    );
}

/** Keyword chips: type and press Enter (or comma). */
export function TagsField({ id, label, value = [], onChange, max, maxLength = 40, placeholder = 'Type and press Enter', error, optional = true }) {
    const [draft, setDraft] = useState('');
    const add = (raw) => {
        const tag = String(raw || '').replace(/\s+/g, ' ').trim().replace(/[;,]+$/, '');
        if (!tag) return;
        if (value.length >= max) return;
        if (!value.some((t) => t.toLowerCase() === tag.toLowerCase())) onChange([...value, tag.slice(0, maxLength)]);
        setDraft('');
    };
    const onKey = (e) => {
        if (e.key === 'Enter' || e.key === ',' || e.key === ';') { e.preventDefault(); add(draft); }
        if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
    };
    // A pasted list ("A; B; C" or one per line) becomes several chips at once.
    const onPaste = (e) => {
        const text = e.clipboardData.getData('text');
        if (!/[;\n,]/.test(text)) return;
        e.preventDefault();
        const room = max - value.length;
        const parts = text.split(/[;\n,]/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
        const next = [...value];
        for (const p of parts) {
            if (next.length >= value.length + room) break;
            if (!next.some((t) => t.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, maxLength));
        }
        onChange(next);
    };
    return (
        <div className="ann-field">
            {label && <label htmlFor={id}>{label} {optional && <span className="ann-optional">(up to {max})</span>}</label>}
            <div className="evm-tags">
                {value.map((t) => (
                    <span key={t} className="evm-tag">
                        {t}
                        <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`}><IconX /></button>
                    </span>
                ))}
                {value.length < max && (
                    <input id={id} type="text" autoComplete="off" maxLength={maxLength + 1} placeholder={value.length ? 'Add another…' : placeholder}
                        value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onPaste={onPaste} onBlur={() => draft.trim() && add(draft)} />
                )}
            </div>
            {error && <span className="ann-error">{error}</span>}
        </div>
    );
}

/** A textarea that holds a list, one item per line — paste straight from a document or sheet. */
export function LinesField({ id, label, value, onChange, max, rows = 5, placeholder, error, required }) {
    const count = linesToList(value).length;
    return (
        <div className="ann-field">
            <label htmlFor={id}>
                {label} {required && <span className="req">*</span>}
                <span className="ann-optional">(one per line{max ? `, up to ${max}` : ''})</span>
                <span className={`evm-count ${max && count > max ? 'is-over' : ''}`}>{count}{max ? `/${max}` : ''}</span>
            </label>
            <textarea id={id} rows={rows} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
            {error && <span className="ann-error">{error}</span>}
        </div>
    );
}

/** Delete button with the house "ghost" look. */
export function DeleteButton({ onClick, disabled, label }) {
    return (
        <button type="button" className="dash-btn dash-btn--ghost ann-history-delete" disabled={disabled} onClick={onClick} aria-label={label} title="Delete">
            <IconTrash />
        </button>
    );
}
