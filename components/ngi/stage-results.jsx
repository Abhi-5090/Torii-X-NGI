'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { celebrate } from './celebrate';

// The "Results" of a stage on the website: the students shortlisted in it, as
// the admin uploaded them (Admin → Website → Selection Process → stage →
// Results). Opens over the page; a click outside the card, Esc or × closes it.
//
// The FINAL stage's list is the selection itself, so it is revealed as
// one (`final`): confetti from both corners first (celebrate.js), then the
// card arrives a beat later with a celebratory heading, and the names cascade
// in one after another. Every earlier stage opens plainly — a shortlist is a
// step, not the finish line. Under prefers-reduced-motion there is no confetti
// and no cascade: the list simply opens.

const CAP = 500; // rows drawn without a search — a search finds anyone
const cache = new Map(); // `${processId}/${stepId}` → the reply, for this visit

const fmtDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const IconResults = () => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
);

const IconStar = () => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
        <path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z" />
    </svg>
);

// Rows that cascade in on the final list (the rest are on screen at once).
const CASCADE_ROWS = 28;
const CASCADE_STEP_MS = 55;
const CASCADE_START_MS = 380;

const IconSearch = () => (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
    </svg>
);

export default function StageResults({ processId, step, onClose, final = false, processName = '' }) {
    const key = `${processId}/${step.id}`;
    const [data, setData] = useState(() => cache.get(key) || null);
    const [problem, setProblem] = useState('');
    const [query, setQuery] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [mounted, setMounted] = useState(false);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    const closeBtn = useRef(null);
    const reduce = useReducedMotion();
    const celebrating = final && !reduce;
    // The cascade runs once, when the list first lands; a search afterwards
    // shows its matches at once.
    const [cascade, setCascade] = useState(celebrating);

    useEffect(() => {
        setMounted(true);
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
        window.addEventListener('keydown', onKey);
        const back = document.activeElement;
        requestAnimationFrame(() => closeBtn.current?.focus({ preventScroll: true }));
        return () => {
            document.body.style.overflow = overflow;
            window.removeEventListener('keydown', onKey);
            if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
        };
    }, []);

    // The final list: confetti the moment it opens (each time it is opened).
    useEffect(() => {
        if (celebrating) celebrate();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!cascade || !data) return undefined;
        const t = window.setTimeout(() => setCascade(false), CASCADE_START_MS + CASCADE_ROWS * CASCADE_STEP_MS + 700);
        return () => window.clearTimeout(t);
    }, [cascade, data]);

    useEffect(() => {
        if (data) return undefined;
        let live = true;
        setProblem('');
        (async () => {
            try {
                const res = await fetch(`/api/site/results/${encodeURIComponent(processId)}/${encodeURIComponent(step.id)}`);
                const json = await res.json().catch(() => null);
                if (!live) return;
                if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not load the results.');
                cache.set(key, json);
                setData(json);
            } catch (e) {
                if (live) setProblem(e.message || 'Could not load the results. Please try again.');
            }
        })();
        return () => { live = false; };
    }, [key, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

    const rows = useMemo(() => (data?.rows || []).map((cells, i) => ({ n: i + 1, cells })), [data]);
    const shown = useMemo(() => {
        const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!q) return rows;
        const bare = q.replace(/[^a-z0-9]/g, '');
        return rows.filter(({ cells }) => cells.some((c) => {
            const v = String(c).toLowerCase();
            // "1nc22cs 010" finds 1NC22CS010; names match as typed.
            return v.includes(q) || (bare.length >= 3 && v.replace(/[^a-z0-9]/g, '').includes(bare));
        }));
    }, [rows, query]);

    if (!mounted) return null;
    const count = data ? rows.length : step.results?.count || 0;
    const announced = fmtDate(data?.announcedAt || step.results?.announcedAt);
    const note = data ? data.note : step.results?.note;
    const searching = Boolean(query.trim());

    return createPortal(
        <motion.div
            className="ngi-res-overlay"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
        >
            <motion.div
                className={`ngi-res-dialog${final ? ' is-final' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="ngi-res-title"
                initial={celebrating ? { opacity: 0, y: 46, scale: 0.9 } : { opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                // Its own timing: the entrance spring (and its delay) must not slow the close.
                exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
                transition={celebrating
                    // A beat after the first confetti, with a little overshoot.
                    ? { delay: 0.22, type: 'spring', stiffness: 260, damping: 22, mass: 0.9 }
                    : { duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            >
                {final ? (
                    <header className="ngi-res-head is-final">
                        {/* Pressing the trophy throws the confetti again. */}
                        <button
                            type="button"
                            className="ngi-res-badge is-final"
                            onClick={() => { if (!reduce) celebrate(); }}
                            aria-label="Celebrate again"
                            title="Celebrate again"
                        >
                            <IconResults />
                            <i aria-hidden="true" /><i aria-hidden="true" />
                        </button>
                        <div className="ngi-res-head-text">
                            <span className="ngi-res-kicker">
                                <IconStar />{step.kicker ? `${step.kicker} · Final Selection` : 'Final Selection'}
                            </span>
                            <h3 id="ngi-res-title">Selected Students</h3>
                            <p className="ngi-res-meta">
                                <b>{count.toLocaleString('en-IN')}</b> {count === 1 ? 'student' : 'students'} selected
                                {processName && <> for <strong>{processName}</strong></>}
                                {announced && <> · Announced {announced}</>}
                            </p>
                        </div>
                        <button type="button" ref={closeBtn} className="ngi-res-close" onClick={onClose} aria-label="Close the list">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                        </button>
                    </header>
                ) : (
                <header className="ngi-res-head">
                    <span className="ngi-res-badge" aria-hidden="true"><IconResults /></span>
                    <div className="ngi-res-head-text">
                        <span className="ngi-res-kicker">{step.kicker ? `${step.kicker} · Results` : 'Results'}</span>
                        <h3 id="ngi-res-title">{step.title}</h3>
                        <p className="ngi-res-meta">
                            <b>{count.toLocaleString('en-IN')}</b> shortlisted
                            {announced && <> · Announced {announced}</>}
                        </p>
                    </div>
                    <button type="button" ref={closeBtn} className="ngi-res-close" onClick={onClose} aria-label="Close the results">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                    </button>
                </header>
                )}

                {/* The final list always carries a message: the admin's, or a congratulation. */}
                {(note || final) && (
                    <p className={`ngi-res-note${final ? ' is-final' : ''}`}>
                        {note || `Congratulations to every student selected${processName ? ` for ${processName}` : ''} — welcome aboard!`}
                    </p>
                )}

                {data && rows.length > 6 && (
                    <label className="ngi-res-search">
                        <IconSearch />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={`Search by ${data.columns.slice(0, 2).join(' or ') || 'name'}…`}
                            aria-label="Search the results"
                        />
                        {searching && <span className="ngi-res-found">{shown.length.toLocaleString('en-IN')} found</span>}
                    </label>
                )}

                <div className="ngi-res-body">
                    {!data && !problem && (
                        <div className="ngi-res-loading" aria-live="polite">
                            {[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ animationDelay: `${i * 90}ms` }} />)}
                            <em>Loading the results…</em>
                        </div>
                    )}
                    {problem && (
                        <div className="ngi-res-problem" role="alert">
                            <p>{problem}</p>
                            <button type="button" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
                        </div>
                    )}
                    {data && (shown.length > 0 ? (
                        <table className="ngi-res-table">
                            <thead>
                                <tr><th scope="col" className="ngi-res-n">#</th>{data.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
                            </thead>
                            <tbody>
                                {shown.slice(0, searching ? shown.length : CAP).map(({ n, cells }, i) => (
                                    <tr
                                        key={n}
                                        className={cascade ? 'is-cascade' : undefined}
                                        style={cascade ? { animationDelay: `${CASCADE_START_MS + Math.min(i, CASCADE_ROWS) * CASCADE_STEP_MS}ms` } : undefined}
                                    >
                                        <td className="ngi-res-n">{n}</td>
                                        {cells.map((c, j) => <td key={data.columns[j]}>{c || '—'}</td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <p className="ngi-res-empty">{searching ? <>No one on this list matches “{query.trim()}”.</> : 'The list is empty.'}</p>
                    ))}
                    {data && !searching && rows.length > CAP && (
                        <p className="ngi-res-more">Showing the first {CAP} of {rows.length.toLocaleString('en-IN')} — search to find anyone on the list.</p>
                    )}
                </div>
            </motion.div>
        </motion.div>,
        document.body
    );
}
