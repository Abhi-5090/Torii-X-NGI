'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { validateAnswers, formatClosesAt, formatOpensAt, opensAtDate, liveRegistrationState, FORM_LIMITS, fileKindOf, fileRuleText, parseWhatsAppLink, whatsappKindOf, whatsappDefaultNote } from '../../lib/process-form-schema';
import WhatsAppGlyph from './whatsapp-glyph';

// The registration form of ONE selection process — its fields are whatever
// the admin built in Admin → Website → Selection Process (shape in
// lib/process-form-schema.js). The same validateAnswers() runs here for
// instant feedback and again on the server, which also re-reads the form, so
// the browser can never decide what is required.
//
// Rendered into <body> so no transformed ancestor in the section can trap the
// fixed overlay, and above the registration modal's layer.

// Short answers share a row on wide screens; the rest take the full width.
const HALF = ['text', 'email', 'phone', 'number', 'date', 'select'];

const initialValues = (fields) => Object.fromEntries(fields.map((f) => [f.id, f.type === 'checkboxes' ? [] : '']));

const IconClose = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
);
const IconCheck = () => (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 13 4 4L19 7" /></svg>
);
const IconShield = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>
);
const IconCopy = () => (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
);

const IconClock = () => (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);

/** Days / hours / minutes / seconds until `target`. */
const splitTime = (targetMs, nowMs) => {
    let s = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    return [['Days', d], ['Hours', h], ['Minutes', m], ['Seconds', s]];
};

const IconFile = () => (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>
);
const IconUploadUp = () => (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
);

const sizeText = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * A "File upload" question: the file goes up the moment it is picked (with a
 * progress bar), and the answer becomes { fileId, name, size }.
 */
function FileControl({ field: f, processId, value, onChange, onBusy, describedBy, invalid }) {
    const [progress, setProgress] = useState(null); // null | 0–100
    const [problem, setProblem] = useState('');
    const [over, setOver] = useState(false);
    const inputRef = useRef(null);
    const xhrRef = useRef(null);
    const kind = fileKindOf(f.accept);
    const maxMB = f.maxMB || 2;

    useEffect(() => () => xhrRef.current?.abort(), []);

    const upload = (file) => {
        if (!file) return;
        setProblem('');
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        if (!kind.ext.includes(ext)) { setProblem(`Please choose a ${fileRuleText(f).split(' · ')[0]} file.`); return; }
        if (file.size > maxMB * 1024 * 1024) { setProblem(`That file is ${sizeText(file.size)}. The limit is ${maxMB} MB — please compress it.`); return; }
        const fd = new FormData();
        fd.append('processId', processId);
        fd.append('fieldId', f.id);
        fd.append('file', file);
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open('POST', '/api/selection/upload');
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)); };
        xhr.onload = () => {
            let json = null;
            try { json = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
            setProgress(null); onBusy(false);
            if (xhr.status >= 200 && xhr.status < 300 && json?.success) onChange({ fileId: json.fileId, name: json.name, size: json.size });
            else setProblem(json?.message || 'Upload failed. Please try again.');
        };
        xhr.onerror = () => { setProgress(null); onBusy(false); setProblem('Network error — please try again.'); };
        setProgress(0); onBusy(true);
        xhr.send(fd);
        if (inputRef.current) inputRef.current.value = '';
    };

    const uploading = progress !== null;
    return (
        <div className={`ngi-spr-file${over ? ' is-over' : ''}${value ? ' has-file' : ''}${invalid || problem ? ' is-invalid' : ''}`} data-field={f.id}>
            <input
                ref={inputRef}
                id={`spr-${f.id}`}
                type="file"
                accept={[...kind.ext.map((e) => `.${e}`), ...kind.mime].join(',')}
                className="ngi-spr-file-input"
                aria-describedby={describedBy}
                aria-invalid={invalid ? 'true' : undefined}
                onChange={(e) => upload(e.target.files?.[0])}
                disabled={uploading}
            />
            {value && !uploading ? (
                <div className="ngi-spr-file-chip">
                    <span className="ngi-spr-file-icon is-done"><IconFile /></span>
                    <span className="ngi-spr-file-meta">
                        <strong title={value.name}>{value.name}</strong>
                        <small>{sizeText(value.size)} · uploaded ✓</small>
                    </span>
                    <button type="button" onClick={() => inputRef.current?.click()}>Replace</button>
                    <button type="button" className="is-remove" onClick={() => onChange('')} aria-label={`Remove ${value.name}`}>Remove</button>
                </div>
            ) : (
                <label
                    htmlFor={`spr-${f.id}`}
                    className="ngi-spr-file-drop"
                    onDragOver={(e) => { e.preventDefault(); if (!uploading) setOver(true); }}
                    onDragLeave={() => setOver(false)}
                    onDrop={(e) => { e.preventDefault(); setOver(false); if (!uploading) upload(e.dataTransfer.files?.[0]); }}
                >
                    <span className="ngi-spr-file-icon"><IconUploadUp /></span>
                    {uploading ? (
                        <span className="ngi-spr-file-meta">
                            <strong>Uploading… {progress}%</strong>
                            <span className="ngi-spr-file-bar"><i style={{ width: `${progress}%` }} /></span>
                        </span>
                    ) : (
                        <span className="ngi-spr-file-meta">
                            <strong><u>Choose a file</u> or drop it here</strong>
                            <small>{fileRuleText(f)}</small>
                        </span>
                    )}
                </label>
            )}
            {problem && <span className="ngi-spr-error" role="alert">{problem}</span>}
        </div>
    );
}

function Field({ field: f, value, error, onChange, processId, onBusy }) {
    const id = `spr-${f.id}`;
    const describedBy = [f.help ? `${id}-help` : null, error ? `${id}-err` : null].filter(Boolean).join(' ') || undefined;
    const common = {
        id, name: f.id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': describedBy, 'data-field': f.id,
    };

    let control;
    switch (f.type) {
        case 'textarea':
            control = <textarea {...common} rows={4} maxLength={FORM_LIMITS.textarea} placeholder={f.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
            break;
        case 'select':
            control = (
                <div className="ngi-spr-select">
                    <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
                        <option value="">{f.placeholder || 'Choose…'}</option>
                        {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
            );
            break;
        case 'radio':
        case 'checkboxes': {
            const multi = f.type === 'checkboxes';
            control = (
                <div className="ngi-spr-choices" role={multi ? 'group' : 'radiogroup'} aria-labelledby={`${id}-label`} aria-describedby={describedBy} data-field={f.id}>
                    {f.options.map((o) => {
                        const on = multi ? value.includes(o) : value === o;
                        return (
                            <label key={o} className={`ngi-spr-choice${on ? ' is-on' : ''}`}>
                                <input
                                    type={multi ? 'checkbox' : 'radio'}
                                    name={f.id}
                                    value={o}
                                    checked={on}
                                    onChange={() => onChange(multi ? (on ? value.filter((x) => x !== o) : [...value, o]) : o)}
                                />
                                <span className="ngi-spr-choice-mark" aria-hidden="true" />
                                <span>{o}</span>
                            </label>
                        );
                    })}
                </div>
            );
            break;
        }
        case 'file':
            control = <FileControl field={f} processId={processId} value={value} onChange={onChange} onBusy={onBusy} describedBy={describedBy} invalid={Boolean(error)} />;
            break;
        default: {
            const type = { email: 'email', phone: 'tel', number: 'number', date: 'date', url: 'url' }[f.type] || 'text';
            const extra = {
                ...(f.type === 'phone' ? { inputMode: 'tel', autoComplete: 'tel-national', maxLength: 16 } : {}),
                ...(f.type === 'email' ? { autoComplete: 'email', maxLength: 160 } : {}),
                ...(f.type === 'number' ? { inputMode: 'decimal', step: 'any', ...(f.min !== null ? { min: f.min } : {}), ...(f.max !== null ? { max: f.max } : {}) } : {}),
                ...(f.type === 'url' ? { inputMode: 'url', maxLength: FORM_LIMITS.url } : {}),
                ...(f.type === 'text' ? { maxLength: FORM_LIMITS.text } : {}),
                ...(f.id === 'full-name' ? { autoComplete: 'name' } : {}),
            };
            control = <input {...common} {...extra} type={type} placeholder={f.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
        }
    }

    const isGroup = f.type === 'radio' || f.type === 'checkboxes';
    return (
        <div className={`ngi-spr-field${HALF.includes(f.type) ? ' is-half' : ''}${error ? ' has-error' : ''}`}>
            {isGroup
                ? <span className="ngi-spr-label" id={`${id}-label`}>{f.label}{f.required && <em aria-hidden="true">*</em>}{f.type === 'checkboxes' && <small> (pick any)</small>}</span>
                : <label className="ngi-spr-label" htmlFor={id}>{f.label}{f.required && <em aria-hidden="true">*</em>}</label>}
            {control}
            {f.help && <span className="ngi-spr-help" id={`${id}-help`}>{f.help}</span>}
            {error && <span className="ngi-spr-error" id={`${id}-err`} role="alert">{error}</span>}
        </div>
    );
}

export default function ProcessRegisterModal({ process, onClose }) {
    const reg = process.registration;
    // On hold: the form waits behind a countdown and opens by itself at
    // "Opens at" (the clock ticks every second until then).
    const [nowMs, setNowMs] = useState(() => Date.now());
    // The server can still say "not yet" / "closed" (another clock, or the admin just changed it).
    const [serverHold, setServerHold] = useState(null); // { kind: 'hold' | 'closed', message, opensAt } | null
    const live = liveRegistrationState(reg, nowMs);
    const waiting = serverHold?.kind || (live === 'open' ? null : live); // 'hold' | 'closed' | null
    useEffect(() => {
        if (waiting !== 'hold') return undefined;
        const t = window.setInterval(() => setNowMs(Date.now()), 1000);
        return () => window.clearInterval(t);
    }, [waiting]);
    // The server's opening time has come: show the form again.
    const serverOpens = opensAtDate(serverHold?.opensAt);
    useEffect(() => {
        if (serverOpens && nowMs >= serverOpens.getTime()) setServerHold(null);
    }, [nowMs]); // eslint-disable-line react-hooks/exhaustive-deps
    const notOpen = (json) => {
        if (!json?.hold && !json?.closed) return false;
        setServerHold({ kind: json.hold ? 'hold' : 'closed', message: json.message || '', opensAt: json.opensAt || '' });
        setNowMs(Date.now());
        return true;
    };
    const fields = reg.fields || [];
    // "Eligible candidates only": the USN is checked against the list first.
    const eligMode = reg.access === 'eligibility';
    const usnLabel = reg.usnLabel || 'USN';
    const [usnInput, setUsnInput] = useState('');
    const [usnError, setUsnError] = useState(null); // { message, kind: 'not' | 'dup' | 'field' }
    const [checking, setChecking] = useState(false);
    const [candidate, setCandidate] = useState(null); // { usn, name, details: [{ label, value }] }
    const [values, setValues] = useState(() => initialValues(fields));
    const [errors, setErrors] = useState({});
    const [banner, setBanner] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(null);
    const [copied, setCopied] = useState(false);
    // The WhatsApp invite on the success screen: did they tap Join? A first
    // close without joining is held once with a reminder (the link is shown only here).
    const [joined, setJoined] = useState(false);
    const [nudge, setNudge] = useState(false);
    const joinRef = useRef(null);
    const [mounted, setMounted] = useState(false);
    const [honey, setHoney] = useState('');
    const [uploads, setUploads] = useState({}); // fieldId → true while its file is uploading
    const uploading = Object.values(uploads).some(Boolean);
    const bodyRef = useRef(null);
    // The cover and title stay pinned at the top; only the questions under them scroll.
    const scrollRef = useRef(null);
    const [scrolled, setScrolled] = useState(false);
    // The pinned cover and Submit bar cover part of the scroll area: tell the
    // browser (scroll-padding), so its own focus scrolling never hides a field.
    useEffect(() => {
        const box = scrollRef.current;
        if (!box) return undefined;
        const pad = () => {
            const head = box.querySelector('.ngi-spr-head');
            const foot = box.querySelector('.ngi-spr-foot');
            box.style.scrollPaddingTop = `${(head?.offsetHeight || 0) + 12}px`;
            box.style.scrollPaddingBottom = `${(foot?.offsetHeight || 0) + 12}px`;
        };
        pad();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(pad) : null;
        box.querySelectorAll('.ngi-spr-head, .ngi-spr-foot').forEach((el) => ro?.observe(el));
        window.addEventListener('resize', pad);
        return () => { ro?.disconnect(); window.removeEventListener('resize', pad); };
    });
    // Centre `el` in the part of the scroll area not covered by the pinned
    // cover (top) and the Submit bar (bottom).
    const reveal = (el) => {
        const box = scrollRef.current;
        if (!el || !box) return;
        const head = box.querySelector('.ngi-spr-head')?.getBoundingClientRect();
        const foot = box.querySelector('.ngi-spr-foot')?.getBoundingClientRect();
        const area = box.getBoundingClientRect();
        const top = head ? head.bottom : area.top;
        const bottom = foot && foot.top > top ? foot.top : area.bottom;
        const r = el.getBoundingClientRect();
        box.scrollBy({ top: (r.top + r.height / 2) - (top + bottom) / 2, behavior: 'smooth' });
    };
    const closeRef = useRef(null);

    // Only answers are worth a "close?" prompt — not a USN typed on the first step.
    const dirty = (!eligMode || candidate) && fields.some((f) => (Array.isArray(values[f.id]) ? values[f.id].length : String(values[f.id] || '').trim()));

    const requestClose = () => {
        if (submitting) return;
        if (!done && dirty && !window.confirm('Close the form? What you have typed will be lost.')) return;
        if (done?.whatsapp && !joined && !nudge) {
            setNudge(true);
            reveal(joinRef.current);
            joinRef.current?.focus({ preventScroll: true });
            return;
        }
        onClose();
    };
    const closeRefFn = useRef(requestClose);
    closeRefFn.current = requestClose;

    useEffect(() => {
        setMounted(true);
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        const opener = document.activeElement;
        const onKey = (e) => { if (e.key === 'Escape') closeRefFn.current(); };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = overflow;
            window.removeEventListener('keydown', onKey);
            if (opener && typeof opener.focus === 'function') opener.focus();
        };
    }, []);

    // First field gets focus once the dialog is on screen.
    useEffect(() => {
        if (!mounted) return undefined;
        const t = window.setTimeout(() => {
            bodyRef.current?.querySelector('input:not([tabindex="-1"]), select, textarea')?.focus({ preventScroll: true });
        }, 260);
        return () => window.clearTimeout(t);
    }, [mounted]);

    const set = (id, v) => {
        setValues((prev) => ({ ...prev, [id]: v }));
        if (errors[id]) setErrors((prev) => { const next = { ...prev }; delete next[id]; return next; });
    };

    const focusFirstError = (errs) => {
        const first = fields.find((f) => errs[f.id]);
        if (!first) return;
        const el = bodyRef.current?.querySelector(`[data-field="${first.id}"]`);
        reveal(el);
        const target = el?.matches('input, select, textarea') ? el : el?.querySelector('input');
        target?.focus({ preventScroll: true });
    };

    const checkUsn = async (e) => {
        e.preventDefault();
        if (checking) return;
        const usn = usnInput.trim();
        if (!usn) { setUsnError({ kind: 'field', message: `Please enter your ${usnLabel}.` }); return; }
        setChecking(true); setUsnError(null); setBanner('');
        try {
            const res = await fetch('/api/selection/eligibility', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ processId: process.id, usn, website: honey }),
            });
            const json = await res.json().catch(() => null);
            if (res.ok && json?.success) {
                setCandidate({ usn: json.usn || usn, name: json.name || '', details: json.details || [] });
                window.setTimeout(() => bodyRef.current?.querySelector('input:not([tabindex="-1"]), select, textarea, .ngi-spr-submit')?.focus({ preventScroll: true }), 120);
                return;
            }
            if (notOpen(json)) return;
            setUsnError({ kind: json?.notEligible ? 'not' : json?.duplicate ? 'dup' : 'field', message: json?.message || 'We could not check that. Please try again.' });
        } catch {
            setUsnError({ kind: 'field', message: 'Network error — please check your connection and try again.' });
        } finally {
            setChecking(false);
        }
    };

    const changeUsn = () => {
        setCandidate(null); setErrors({}); setBanner('');
        window.setTimeout(() => document.getElementById('spr-usn')?.focus(), 60);
    };

    const submit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        if (uploading) { setBanner('Please wait — your file is still uploading.'); return; }
        setBanner('');
        const check = validateAnswers(fields, values);
        if (!check.ok) {
            setErrors(check.errors);
            focusFirstError(check.errors);
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch('/api/selection/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ processId: process.id, answers: values, website: honey, ...(eligMode ? { usn: candidate?.usn } : {}) }),
            });
            const json = await res.json().catch(() => null);
            if (res.ok && json?.success) {
                // Only a real WhatsApp address becomes a button.
                const wa = json.whatsapp && parseWhatsAppLink(json.whatsapp.link);
                setDone({
                    registrationId: json.registrationId,
                    message: json.message || reg.successMessage,
                    whatsapp: wa?.url ? { link: wa.url, kind: whatsappKindOf(json.whatsapp.kind).value, note: json.whatsapp.note || '' } : null,
                });
                scrollRef.current?.scrollTo({ top: 0 });
                return;
            }
            if (notOpen(json)) return;
            if (eligMode && (json?.notEligible || (json?.duplicate && !json?.errors))) {
                setCandidate(null);
                setUsnError({ kind: json.notEligible ? 'not' : 'dup', message: json.message });
                return;
            }
            if (json?.errors) { setErrors(json.errors); focusFirstError(json.errors); }
            setBanner(json?.message || 'We could not submit your registration. Please try again.');
        } catch {
            setBanner('Network error — please check your connection and try again.');
        } finally {
            setSubmitting(false);
        }
    };

    const copyId = async () => {
        try {
            await navigator.clipboard.writeText(done.registrationId);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch { /* clipboard blocked: the ID is on screen to copy by hand */ }
    };

    if (!mounted) return null;
    const closes = formatClosesAt(reg.closesAt);
    const requiredCount = fields.filter((f) => f.required).length;

    return createPortal(
        <motion.div
            className="ngi-spr-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}
        >
            <motion.div
                className="ngi-spr-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="ngi-spr-title"
                initial={{ opacity: 0, y: 28, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            >
                {/* Stays in the corner while the cover and form scroll under it. */}
                <button type="button" className="ngi-spr-close" onClick={requestClose} ref={closeRef} aria-label="Close" disabled={submitting}><IconClose /></button>

                <div
                    className="ngi-spr-scroll"
                    ref={scrollRef}
                    onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}
                    onFocus={(e) => {
                        // Tabbing to a field still hidden under the pinned cover or the Submit
                        // bar (checked just after the browser's own focus scroll): bring it out.
                        const t = e.target;
                        if (!t.matches('input, select, textarea, button, a') || t.closest('.ngi-spr-head, .ngi-spr-foot')) return;
                        window.setTimeout(() => {
                            const box = scrollRef.current;
                            if (!box) return;
                            const head = box.querySelector('.ngi-spr-head')?.getBoundingClientRect();
                            const foot = box.querySelector('.ngi-spr-foot')?.getBoundingClientRect();
                            const r = t.getBoundingClientRect();
                            if ((head && r.top < head.bottom) || (foot && r.bottom > foot.top)) reveal(t);
                        }, 30);
                    }}
                >
                <header className={`ngi-spr-head${process.cover ? ' has-cover' : ' is-blank'}${scrolled ? ' is-scrolled' : ''}`}>
                    {/* The whole 16:9 cover, edge to edge, as on the website — never
                        cropped or shaded. The blurred copy only shows if a cover is not 16:9. */}
                    {process.cover && (
                        <div className="ngi-spr-head-media">
                            <img className="ngi-spr-head-blur" src={process.cover} alt="" aria-hidden="true" />
                            <img className="ngi-spr-head-img" src={process.cover} alt={`${process.name} cover`} />
                        </div>
                    )}
                    <div className="ngi-spr-head-text">
                        <span className="ngi-spr-kicker">{done ? 'Registered' : waiting === 'hold' ? 'Registration · on hold' : waiting === 'closed' ? 'Registration · closed' : 'Registration'}</span>
                        <h3 id="ngi-spr-title">{process.name}</h3>
                        {process.subtitle && <span className="ngi-spr-sub">{process.subtitle}</span>}
                    </div>
                </header>

                {done ? (
                    <div className="ngi-spr-body ngi-spr-done" ref={bodyRef}>
                        <motion.span
                            className="ngi-spr-done-tick"
                            initial={{ scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                        >
                            <IconCheck />
                        </motion.span>
                        <h4>You are registered!</h4>
                        <p className="ngi-spr-done-lead">Your registration ID for <strong>{process.name}</strong></p>
                        <div className="ngi-spr-id">
                            <code>{done.registrationId}</code>
                            <button type="button" onClick={copyId}><IconCopy />{copied ? 'Copied' : 'Copy'}</button>
                        </div>
                        {done.whatsapp && (() => {
                            const k = whatsappKindOf(done.whatsapp.kind);
                            return (
                                <motion.div
                                    className={`ngi-spr-wa${nudge && !joined ? ' is-nudge' : ''}${joined ? ' is-joined' : ''}`}
                                    role="region"
                                    aria-labelledby="ngi-spr-wa-title"
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={nudge && !joined ? { opacity: 1, y: 0, x: [0, -7, 7, -5, 5, 0] } : { opacity: 1, y: 0 }}
                                    transition={{ duration: nudge && !joined ? 0.45 : 0.35, delay: nudge ? 0 : 0.25 }}
                                    key={nudge ? 'nudge' : 'wa'}
                                >
                                    <p id="ngi-spr-wa-title" className="ngi-spr-wa-title">{joined ? 'WhatsApp opened' : 'One last step'}</p>
                                    <p className="ngi-spr-wa-text">
                                        {joined
                                            ? <>Tap <strong>{k.value === 'channel' ? 'Follow' : 'Join'}</strong> in WhatsApp to finish. Did not open? Use the button again.</>
                                            : done.whatsapp.note || whatsappDefaultNote(k.value)}
                                    </p>
                                    <a
                                        ref={joinRef}
                                        href={done.whatsapp.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ngi-spr-wa-btn"
                                        onClick={() => setJoined(true)}
                                    >
                                        <WhatsAppGlyph size={20} />
                                        <span>{joined ? 'Open WhatsApp again' : k.join}</span>
                                        <svg className="ngi-spr-wa-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
                                    </a>
                                    {nudge && !joined && (
                                        <p className="ngi-spr-wa-warn" role="alert">You have not joined yet — this link is shown only here, right after you register.</p>
                                    )}
                                </motion.div>
                            );
                        })()}
                        {done.message && <p className="ngi-spr-done-msg">{done.message}</p>}
                        <p className="ngi-spr-done-tip">Take a screenshot of this screen for your records.</p>
                        <button type="button" className={`ngi-spr-submit${done.whatsapp && !joined ? ' is-quiet' : ''}`} onClick={requestClose}>
                            {done.whatsapp && !joined && nudge ? 'Close without joining' : 'Done'}
                        </button>
                    </div>
                ) : waiting ? (() => {
                    // On hold (countdown to "Opens at") or closed while the page was open.
                    const opensValue = serverHold?.opensAt || reg.opensAt;
                    const opens = waiting === 'hold' ? opensAtDate(opensValue) : null;
                    const when = opens ? formatOpensAt(opensValue) : '';
                    return (
                        <div className={`ngi-spr-body ngi-spr-wait is-${waiting}`} ref={bodyRef}>
                            <motion.span className="ngi-spr-wait-icon" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
                                {waiting === 'hold' ? <IconClock /> : <IconClose />}
                            </motion.span>
                            {waiting === 'hold' ? (
                                <>
                                    <h4>Registrations open soon</h4>
                                    {opens ? (
                                        <>
                                            <p className="ngi-spr-wait-lead">Registrations for <strong>{process.name}</strong> open in</p>
                                            <div className="ngi-spr-countdown" role="timer" aria-live="off" aria-label={`Opens ${when}`}>
                                                {splitTime(opens.getTime(), nowMs).map(([label, n]) => (
                                                    <span key={label} className="ngi-spr-countdown-cell">
                                                        <b>{String(n).padStart(2, '0')}</b>
                                                        <small>{label}</small>
                                                    </span>
                                                ))}
                                            </div>
                                            <p className="ngi-spr-wait-when">Opens on <strong>{when}</strong></p>
                                            <p className="ngi-spr-done-tip">Keep this page open — the form appears here by itself when registrations open.</p>
                                        </>
                                    ) : (
                                        <p className="ngi-spr-wait-lead">{serverHold?.message || <>Registrations for <strong>{process.name}</strong> are on hold right now. They will open soon — please check back later.</>}</p>
                                    )}
                                </>
                            ) : (
                                <>
                                    <h4>Registrations closed</h4>
                                    <p className="ngi-spr-wait-lead">{serverHold?.message || <>Registrations for <strong>{process.name}</strong> are closed.</>}</p>
                                </>
                            )}
                            <button type="button" className="ngi-spr-submit" onClick={onClose}>Okay</button>
                        </div>
                    );
                })() : eligMode && !candidate ? (
                    <form className="ngi-spr-form" onSubmit={checkUsn} noValidate>
                        <div className="ngi-spr-body" ref={bodyRef}>
                            <div className="ngi-spr-elig-intro">
                                <span className="ngi-spr-elig-badge"><IconShield /> Eligible candidates only</span>
                                <p>This drive is open only to the candidates on the eligibility list. Enter your {usnLabel} to continue.{closes && <> Registrations close <strong>{closes}</strong>.</>}</p>
                            </div>
                            <div className={`ngi-spr-field ngi-spr-usn${usnError ? ' has-error' : ''}`}>
                                <label className="ngi-spr-label" htmlFor="spr-usn">Your {usnLabel}<em aria-hidden="true">*</em></label>
                                <input
                                    id="spr-usn"
                                    type="text"
                                    autoComplete="off"
                                    autoCapitalize="characters"
                                    spellCheck={false}
                                    maxLength={40}
                                    placeholder="e.g. 1NC22CS001"
                                    value={usnInput}
                                    aria-invalid={usnError ? 'true' : undefined}
                                    aria-describedby={usnError ? 'spr-usn-err' : undefined}
                                    onChange={(e) => { setUsnInput(e.target.value.toUpperCase()); if (usnError) setUsnError(null); }}
                                />
                            </div>
                            {usnError && (
                                <div className={`ngi-spr-elig-result is-${usnError.kind}`} id="spr-usn-err" role="alert">
                                    <strong>{usnError.kind === 'not' ? 'Not on the eligibility list' : usnError.kind === 'dup' ? 'Already registered' : 'Please check'}</strong>
                                    <span>{usnError.message}</span>
                                </div>
                            )}
                            {banner && <div className="ngi-spr-banner" role="alert">{banner}</div>}
                            <div className="ngi-spr-hp" aria-hidden="true">
                                <label htmlFor="spr-website">Website</label>
                                <input id="spr-website" type="text" tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
                            </div>
                        </div>
                        <footer className="ngi-spr-foot">
                            <button type="button" className="ngi-spr-cancel" onClick={requestClose} disabled={checking}>Cancel</button>
                            <button type="submit" className="ngi-spr-submit" disabled={checking}>
                                {checking ? <><span className="ngi-spr-spinner" aria-hidden="true" />Checking…</> : 'Check eligibility'}
                            </button>
                        </footer>
                    </form>
                ) : (
                    <form className="ngi-spr-form" onSubmit={submit} noValidate>
                        <div className="ngi-spr-body" ref={bodyRef}>
                            {candidate && (
                                <div className="ngi-spr-elig-card">
                                    <div className="ngi-spr-elig-card-head">
                                        <span className="ngi-spr-elig-tick" aria-hidden="true"><IconCheck /></span>
                                        <div>
                                            <strong>{candidate.name ? `Hi ${candidate.name.split(' ')[0]}, you are eligible` : 'You are on the eligibility list'}</strong>
                                            <span>Please check these details are yours.</span>
                                        </div>
                                        <button type="button" className="ngi-spr-elig-change" onClick={changeUsn} disabled={submitting}>Not you?</button>
                                    </div>
                                    <dl className="ngi-spr-elig-details">
                                        {candidate.details.map((d) => (
                                            <div key={d.label}><dt>{d.label}</dt><dd>{d.value || '—'}</dd></div>
                                        ))}
                                    </dl>
                                </div>
                            )}

                            {(!eligMode || fields.length > 0) && <p className="ngi-spr-intro">
                                {eligMode && <strong className="ngi-spr-intro-head">A few more details</strong>}
                                {requiredCount ? <>Fields marked <em>*</em> are required.</> : 'Fill in your details below.'}
                                {!eligMode && closes && <> Registrations close <strong>{closes}</strong>.</>}
                            </p>}

                            {banner && <div className="ngi-spr-banner" role="alert">{banner}</div>}

                            <div className="ngi-spr-grid">
                                {fields.map((f) => (
                                    <Field
                                        key={f.id}
                                        field={f}
                                        value={values[f.id]}
                                        error={errors[f.id]}
                                        onChange={(v) => set(f.id, v)}
                                        processId={process.id}
                                        onBusy={(b) => setUploads((u) => ({ ...u, [f.id]: b }))}
                                    />
                                ))}
                            </div>

                            {/* Honeypot — invisible to people, irresistible to bots. */}
                            <div className="ngi-spr-hp" aria-hidden="true">
                                <label htmlFor="spr-website">Website</label>
                                <input id="spr-website" type="text" tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
                            </div>
                        </div>

                        <footer className="ngi-spr-foot">
                            <button type="button" className="ngi-spr-cancel" onClick={requestClose} disabled={submitting}>Cancel</button>
                            <button type="submit" className="ngi-spr-submit" disabled={submitting || uploading}>
                                {submitting ? <><span className="ngi-spr-spinner" aria-hidden="true" />Submitting…</> : eligMode && !fields.length ? 'Confirm Registration' : 'Submit Registration'}
                            </button>
                        </footer>
                    </form>
                )}
                </div>
            </motion.div>
        </motion.div>,
        document.body
    );
}
