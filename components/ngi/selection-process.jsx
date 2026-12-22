'use client';
import React, { useRef, useState, useEffect } from 'react';
import { AnimatePresence, motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { SelectionIcon } from './selection-icons';
import { builtInProcesses } from '../../lib/site-view';
import { toSiteProcess } from '../../lib/site-schema';
import { formatClosesAt, formatOpensAt, liveRegistrationState } from '../../lib/process-form-schema';
import dynamic from 'next/dynamic';
import ProcessRegisterModal from './process-register-modal';

// The attachment viewer (book page-turns) loads only when a student opens one.
const AttachmentViewer = dynamic(() => import('./attachment-viewer'), { ssr: false });
const StageResults = dynamic(() => import('./stage-results'), { ssr: false });

// A stage's "Results" button (the modal itself loads on the first click).
const IconResults = () => (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
);

// On the cover: at most this many attachment chips; the rest behind "+N".
const COVER_CHIPS = 2;

const IconDoc = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" />
    </svg>
);
const IconPhoto = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-9 9" />
    </svg>
);

// The selection process, drawn as a funnel rather than a plain timeline.
//
// A list of eight stages would be accurate but would miss the point: this is a
// SELECTION, and the field narrows three times along the way. So the rail
// physically closes in — the backdrop tapers, each card past a gate pulls its
// right edge further in, and the spine thins — and the three shortlisting gates
// are drawn as bands across the rail rather than as another line of body copy.
//
// Single column at every width, on purpose. An alternating left/right timeline
// looks richer on a desktop, but it splits the eye across the centre line and
// the narrowing stops being readable — and most students open this on a phone,
// where alternating collapses to a single column anyway.
//
// Three layers of motion, in order of how loud they are:
//   1. AMBIENT — drifting orbs, radar rings and two wave bands behind
//      everything. Never competes with the text; it exists so a long scroll
//      through eight stages does not read as a static document.
//   2. SCROLL-LINKED — the spine fills as the rail travels, with a comet head
//      riding the fill. This is the progress bar through the funnel.
//   3. ON-REACH — whichever stage is nearest the middle of the screen is the
//      active one: its node wobbles once and keeps pulsing rings, its card
//      takes the accent border, a sheen sweeps across it and an accent bar
//      grows down its left edge. Exactly one stage is ever active.
//
// Nothing is scroll-jacked: the page scrolls at the speed the reader chose.
//
// Processes come from Admin → Website → Selection Process (`processes`, read
// on the server; shape in lib/site-schema.js toSiteProcess — stage numbers,
// funnel tiers and the meta counts are derived there, never typed in). Each
// process leads with its 16:9 cover and a Register button (the form is built
// per process in the admin — process-register-modal.jsx). With SEVERAL, the
// covers sit on a turning prism (a pentagon for five) and the funnel below
// follows the face in front (see ProcessShowcase).

// Stage icons live in selection-icons.jsx, shared with the admin's stage editor.

const IconGate = () => (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m5 7 7 6 7-6" />
        <path d="m5 13 7 6 7-6" opacity="0.45" />
    </svg>
);

// Two seamless wave bands for the ambient layer.
//
// The trick that makes the loop invisible: draw the path over SIX periods
// (2880 user units) inside a 1440-wide viewBox, then slide it left by exactly
// ONE period. At the end of the cycle the path is identical to its start, so
// the animation restarts with no visible jump. Relative curve commands (c / s)
// make the repetition a single .repeat().
const wavePath = (period, amp, baseline) => {
    const q = period / 4;
    const seg = `c ${q} ${-amp} ${q * 2} ${-amp} ${q * 2} 0 s ${q * 2} ${amp} ${q * 2} 0 `;
    return `M 0 ${baseline} ` + seg.repeat(Math.ceil(2880 / period)) + 'L 2880 240 L 0 240 Z';
};

const WAVE_SLOW = wavePath(480, 34, 128);
const WAVE_FAST = wavePath(360, 22, 158);

const FALLBACK = builtInProcesses().map((p) => toSiteProcess(p));

// ── Registration state on the visitor's clock ───────────────────────────────
//
// The page is regenerated at most once a minute, so an opening or closing
// time can pass while a stale page is open. After mount the state is
// re-checked against the visitor's clock (the server enforces the same rule on
// submit). Before mount the server's answer is used, so hydration matches.
//   open   → Register button
//   hold   → Register button too; it says how long until registrations open
//   closed → nothing at all
function useLiveState(reg) {
    const [now, setNow] = useState(null);
    useEffect(() => {
        setNow(Date.now());
        const t = window.setInterval(() => setNow(Date.now()), 15000);
        return () => window.clearInterval(t);
    }, []);
    if (now === null) return reg?.state || 'off';
    return liveRegistrationState(reg, now);
}
const showsButton = (state) => state === 'open' || state === 'hold';

const IconArrow = ({ dir = 'right' }) => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dir === 'right' ? <path d="M5 12h14M13 6l6 6-6 6" /> : <path d="M19 12H5M11 6l-6 6 6 6" />}
    </svg>
);

/** "Register Now" for one process (open or on hold), or nothing (off / closed). */
function RegisterBar({ process, onRegister, compact = false }) {
    const reg = process.registration;
    const state = useLiveState(reg);
    if (!showsButton(state)) return null;
    const closes = formatClosesAt(reg.closesAt);
    if (state === 'hold') {
        const opens = formatOpensAt(reg.opensAt);
        return (
            <div className={`ngi-sp-regbar is-hold${compact ? ' is-compact' : ''}`}>
                <button type="button" className="ngi-sp-register-btn" onClick={() => onRegister(process)}>
                    <span>{reg.buttonLabel || 'Register Now'}</span>
                    <IconArrow />
                </button>
                <span className="ngi-sp-regbar-when">
                    <span className="ngi-sp-reg-pill is-hold"><i aria-hidden="true" />On hold</span>
                    {opens ? `Opens ${opens}` : 'Opening soon'}
                </span>
            </div>
        );
    }
    return (
        <div className={`ngi-sp-regbar${compact ? ' is-compact' : ''}`}>
            <button type="button" className="ngi-sp-register-btn" onClick={() => onRegister(process)}>
                <span>{reg.buttonLabel || 'Register Now'}</span>
                <IconArrow />
            </button>
            <span className="ngi-sp-regbar-when">
                <span className="ngi-sp-reg-pill is-open"><i aria-hidden="true" />Open</span>
                {closes ? `Closes ${closes}` : 'Registrations are open'}
            </span>
        </div>
    );
}

/** The finish line of the funnel: register for the process just read (not when closed). */
function RegisterCta({ process, onRegister }) {
    const state = useLiveState(process.registration);
    if (!showsButton(state)) return null;
    return (
        <div className="ngi-sp-cta">
            <div className="ngi-sp-cta-text">
                <span className="ngi-sp-cta-kicker">{process.name}</span>
                <h3>{state === 'hold' ? 'Registrations open soon' : 'Ready to start at stage 01?'}</h3>
                <p>{state === 'hold'
                    ? 'Read through the stages now — the Register button shows how long until registrations open.'
                    : 'Registration takes a couple of minutes. Keep your registration ID — every update about the next stage is posted against it.'}</p>
            </div>
            <RegisterBar process={process} onRegister={onRegister} compact />
        </div>
    );
}

/**
 * Everything written ON the cover, laid out on the NGI × ToriiMinds banner
 * template's own grid: the template keeps its logo row 6.5% in from the left
 * at 8.7–19% of the height, and the company logo in the middle 28–72%. So
 *   top right    — the attachments (flyers, PDFs; and "02/05" with several), on the logo row
 *   bottom left  — name, subtitle and closing date, under the company logo
 *   bottom right — Register (open, or on hold: it then says when it opens)
 * all inset by the same 6.5% / 8.7% margins. Sizes are fractions of the cover
 * width, so the layout is identical on every screen — only smaller.
 */
function CoverOverlay({ process: p, index, count, interactive, onRegister, onOpen }) {
    const reg = p.registration;
    const state = useLiveState(reg);
    const closes = formatClosesAt(reg?.closesAt);
    const opens = formatOpensAt(reg?.opensAt);
    const files = p.attachments || [];
    // Under the name: when it closes (open) or when it opens (on hold).
    const when = state === 'open' && closes ? `Closes ${closes}` : state === 'hold' ? (opens ? `Opens ${opens}` : 'Registrations opening soon') : '';
    return (
        <>
            {(files.length > 0 || count > 1) && (
                <span className="ngi-sp-ov-top">
                    {/* The admin's flyers / PDFs: each opens the viewer. */}
                    {files.slice(0, COVER_CHIPS).map((a, j) => (
                        <button
                            key={a.id}
                            type="button"
                            className="ngi-sp-ov-file"
                            tabIndex={interactive ? 0 : -1}
                            onClick={(e) => { if (!interactive) return; e.stopPropagation(); onOpen(p, j); }}
                            title={a.name}
                            aria-label={`Open ${a.name} (${a.kind === 'pdf' ? `PDF, ${a.pages.length} page${a.pages.length === 1 ? '' : 's'}` : 'image'})`}
                        >
                            <span className="ngi-sp-ov-file-icon">{a.kind === 'pdf' ? <IconDoc /> : <IconPhoto />}</span>
                            <span className="ngi-sp-ov-file-name">{a.name}</span>
                        </button>
                    ))}
                    {files.length > COVER_CHIPS && (
                        <button
                            type="button"
                            className="ngi-sp-ov-file is-more"
                            tabIndex={interactive ? 0 : -1}
                            onClick={(e) => { if (!interactive) return; e.stopPropagation(); onOpen(p, COVER_CHIPS); }}
                            aria-label={`${files.length - COVER_CHIPS} more attachment${files.length - COVER_CHIPS === 1 ? '' : 's'}`}
                        >
                            +{files.length - COVER_CHIPS}
                        </button>
                    )}
                    {count > 1 && <span className="ngi-sp-ov-index">{String(index + 1).padStart(2, '0')}<small>/{String(count).padStart(2, '0')}</small></span>}
                </span>
            )}
            <span className="ngi-sp-ov-bottom">
                <span className="ngi-sp-ov-card">
                    <strong className="ngi-sp-ov-name">{p.name}</strong>
                    {(p.subtitle || when) && (
                        <span className="ngi-sp-ov-meta">
                            {p.subtitle && <span>{p.subtitle}</span>}
                            {when && <span className={`ngi-sp-ov-closes${state === 'hold' ? ' is-hold' : ''}`}>{when}</span>}
                        </span>
                    )}
                </span>
                {showsButton(state) && (
                    <button
                        type="button"
                        className="ngi-sp-ov-register"
                        tabIndex={interactive ? 0 : -1}
                        onClick={(e) => { if (!interactive) return; e.stopPropagation(); onRegister(p); }}
                        aria-label={`${reg.buttonLabel || 'Register Now'} — ${p.name}`}
                    >
                        <span>{reg.buttonLabel || 'Register Now'}</span>
                        <span className="ngi-sp-ov-arrow" aria-hidden="true"><IconArrow /><IconArrow /></span>
                    </button>
                )}
            </span>
        </>
    );
}

// ── The carousel ────────────────────────────────────────────────────────────
//
// Every process leads with its 16:9 cover. With several, the covers sit on the
// faces of a prism that turns round a vertical axis: 2 flip like a card, 3 make
// a triangle, 4 a box, 5 a pentagon, and so on. Each face is pushed out from
// the centre by its apothem, (width / 2) / tan(π / N), written as a multiple of
// the --sp-face-w width so one number works at every breakpoint; the whole
// prism is pulled back by the same amount, so the face in front lands at
// exactly its drawn size and its neighbours peek in, smaller, at the sides.
//
// `turn` only ever counts up or down, never wraps, so going from the last
// process to the first keeps turning the same way instead of spinning back.
//
// It turns by itself while on screen, not hovered or focused, and until the
// visitor picks a process (arrows, tabs, a side face or a swipe) — after that
// it is theirs. Under prefers-reduced-motion it never turns by itself and
// switches without the rotation.
const TURN_MS = 5200;

function ProcessShowcase({ processes, active, onPick, onRegister, onOpen }) {
    const n = processes.length;
    const multi = n > 1;
    const angle = 360 / n;
    const depth = n <= 2 ? 0.002 : 0.5 / Math.tan(Math.PI / n);
    const [turn, setTurn] = useState(active);
    const [paused, setPaused] = useState(false);
    const [inView, setInView] = useState(false);
    const [picked, setPicked] = useState(false);
    const [mounted, setMounted] = useState(false);
    const prefersReduced = useReducedMotion();
    const reduce = mounted && prefersReduced;
    const blockRef = useRef(null);
    const swipe = useRef(null);

    useEffect(() => { setMounted(true); }, []);

    // Face in front for the current turn.
    const front = ((turn % n) + n) % n;
    useEffect(() => { if (front !== active) onPick(front); }, [front]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const el = blockRef.current;
        if (!el) return undefined;
        const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    const running = multi && mounted && inView && !paused && !picked && !reduce;
    useEffect(() => {
        if (!running) return undefined;
        const t = window.setTimeout(() => setTurn((x) => x + 1), TURN_MS);
        return () => window.clearTimeout(t);
    }, [running, turn]);

    // Shortest way round to face i.
    const goTo = (i) => {
        if (!multi) return;
        setPicked(true);
        let delta = i - front;
        if (delta > n / 2) delta -= n;
        if (delta < -n / 2) delta += n;
        setTurn((x) => x + delta);
    };
    const step = (d) => { if (multi) { setPicked(true); setTurn((x) => x + d); } };

    // Swipe on touch screens; a tap still reaches the face under the finger.
    const onPointerDown = (e) => { swipe.current = { x: e.clientX, y: e.clientY }; };
    const onPointerUp = (e) => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || !multi) return;
        const dx = e.clientX - start.x;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(e.clientY - start.y)) {
            step(dx < 0 ? 1 : -1);
            swipe.current = 'swiped';
        }
    };

    return (
        <div
            className={`ngi-sp-show${multi ? ' is-multi' : ' is-single'}${running ? ' is-running' : ''}`}
            ref={blockRef}
            style={{ '--sp-faces': n }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}
        >
            <div className="ngi-sp-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
                <div className="ngi-sp-stage-glow" aria-hidden="true" />
                <div
                    className={`ngi-sp-prism${reduce ? ' is-still' : ''}`}
                    style={{ transform: `translateZ(calc(var(--sp-face-w) * ${-depth})) rotateY(${-turn * angle}deg)` }}
                >
                    {processes.map((p, i) => (
                        <div
                            key={p.key}
                            className={`ngi-sp-cover${i === front ? ' is-front' : ''}${p.cover ? '' : ' is-blank'} tone-${i % 4}`}
                            style={{ transform: `rotateY(${i * angle}deg) translateZ(calc(var(--sp-face-w) * ${depth}))` }}
                            onClick={() => { if (swipe.current !== 'swiped' && i !== front) goTo(i); }}
                            aria-hidden={i === front ? undefined : 'true'}
                        >
                            {/* The cover as uploaded — no tint. Name, subtitle, attachments
                                and Register sit on it in small glass pieces (CoverOverlay). */}
                            {p.cover
                                ? <img src={p.cover} alt={p.name} draggable="false" loading={i === front ? 'eager' : 'lazy'} />
                                : <span className="ngi-sp-cover-blank" aria-hidden="true" />}
                            <CoverOverlay process={p} index={i} count={n} interactive={i === front} onRegister={onRegister} onOpen={onOpen} />
                        </div>
                    ))}
                </div>
                {multi && (
                    <>
                        <button type="button" className="ngi-sp-nav is-prev" onClick={() => step(-1)} aria-label="Previous process"><IconArrow dir="left" /></button>
                        <button type="button" className="ngi-sp-nav is-next" onClick={() => step(1)} aria-label="Next process"><IconArrow /></button>
                    </>
                )}
            </div>

            {/* Several processes: one slim row of tabs to pick from (and the
                time left before the next turn). One process: nothing below the
                cover — everything is on it. */}
            {multi && (
                <div className="ngi-sp-switch-tabs" role="tablist" aria-label="Selection processes">
                    {processes.map((p, i) => (
                        <button
                            key={p.key}
                            type="button"
                            role="tab"
                            aria-selected={i === front}
                            className={i === front ? 'is-active' : ''}
                            onClick={() => goTo(i)}
                        >
                            <span className="ngi-sp-switch-tab-num">{String(i + 1).padStart(2, '0')}</span>
                            <span className="ngi-sp-switch-tab-name">{p.name}</span>
                            {/* Fills over TURN_MS while the carousel is turning by itself. */}
                            {i === front && running && <span key={turn} className="ngi-sp-switch-progress" style={{ animationDuration: `${TURN_MS}ms` }} />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

const SelectionProcess = ({ processes }) => {
    const list = processes?.length ? processes : FALLBACK;
    const [active, setActive] = useState(0);
    const [registering, setRegistering] = useState(null);
    const [viewing, setViewing] = useState(null); // { process, start }
    const [results, setResults] = useState(null); // { processId, step } — a stage's announced results
    const process = list[active] || list[0];
    const steps = process.steps;
    const multi = list.length > 1;

    const sectionRef = useRef(null);
    const railRef = useRef(null);
    const rowRefs = useRef([]);
    // A shorter process leaves stale refs behind; trim to this one's stages.
    rowRefs.current.length = steps.length;

    // Which stage is currently nearest the middle of the screen. -1 until the
    // first measurement, which is also what the server renders — so hydration
    // matches and no card flashes an active state before any scrolling.
    const [activeIdx, setActiveIdx] = useState(-1);

    // The ambient layer is expensive to run forever on a phone, so its
    // animations are paused in CSS until the section is actually on screen.
    const [isLive, setIsLive] = useState(false);

    // Ties the spine's fill to how far the rail has travelled up the viewport.
    // The offsets start the fill once the rail's top is about two-thirds up the
    // screen and finish it before the last card leaves, so the line is full
    // exactly when the final stage is being read — not a screen too late.
    const { scrollYProgress } = useScroll({
        target: railRef,
        offset: ['start 78%', 'end 88%']
    });
    const fillHeight = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

    // ── On-reach: pick the one stage closest to the middle of the viewport ──
    //
    // Deliberately NOT an IntersectionObserver per row. An observer fires on
    // crossings, so two tall cards can both be "intersecting" at once and a
    // short gate band can slip between two callbacks — neither gives a single
    // unambiguous answer. Distance-to-centre does, and for eight rows it costs
    // nothing to compute.
    //
    // The observer's only job is deciding whether to listen at all: the scroll
    // handler is attached when the section comes into view and removed when it
    // leaves, so scrolling the rest of the page runs no code from here.
    useEffect(() => {
        const section = sectionRef.current;
        if (!section) return undefined;

        let queued = false;

        const measure = () => {
            queued = false;
            const mid = window.innerHeight / 2;
            let best = -1;
            let bestDist = Infinity;

            rowRefs.current.forEach((el, i) => {
                if (!el) return;
                const r = el.getBoundingClientRect();
                // Skip rows that are entirely off screen, so scrolling past the
                // section cannot hand the highlight to a row nobody can see.
                if (r.bottom < 0 || r.top > window.innerHeight) return;
                const d = Math.abs((r.top + r.bottom) / 2 - mid);
                if (d < bestDist) { bestDist = d; best = i; }
            });

            // Nothing on screen → keep the last highlight rather than dropping
            // every card back to its resting state in the middle of a scroll.
            setActiveIdx((prev) => (best === -1 ? prev : best));
        };

        const onScroll = () => {
            if (queued) return;
            queued = true;
            window.requestAnimationFrame(measure);
        };

        const io = new IntersectionObserver(([entry]) => {
            setIsLive(entry.isIntersecting);
            if (entry.isIntersecting) {
                window.addEventListener('scroll', onScroll, { passive: true });
                window.addEventListener('resize', onScroll, { passive: true });
                measure();
            } else {
                window.removeEventListener('scroll', onScroll);
                window.removeEventListener('resize', onScroll);
            }
        }, { rootMargin: '140px 0px 140px 0px' });

        io.observe(section);

        return () => {
            io.disconnect();
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    // Reveal used by every card and gate. framer-motion applies the visitor's
    // reduced-motion preference to these itself — measured: with the preference
    // on, every row lands at its final state with no travel. The one thing it
    // does NOT handle is the scroll-linked spine below, which it simply freezes
    // at 0% — that is covered in CSS instead.
    const reveal = (delay = 0) => ({
        initial: { opacity: 0, y: 26 },
        whileInView: { opacity: 1, y: 0 },
        transition: { duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }
    });

    return (
        <section
            id="selection-process"
            className={`ngi-sp${isLive ? ' is-live' : ''}`}
            ref={sectionRef}
        >
            {/* ── Ambient layer ──────────────────────────────────────────────
                Everything in here is decorative and transform/opacity-only, so
                it composites on the GPU and never reflows the page. Paused
                unless .is-live, and switched off entirely under
                prefers-reduced-motion. */}
            <div className="ngi-sp-ambient" aria-hidden="true">
                <span className="ngi-sp-orb ngi-sp-orb-1" />
                <span className="ngi-sp-orb ngi-sp-orb-2" />
                <span className="ngi-sp-orb ngi-sp-orb-3" />

                {/* Radar rings — the radiating circles. Three rings per cluster,
                    each starting a third of a cycle apart so the cluster emits
                    continuously instead of in bursts. */}
                <span className="ngi-sp-radar ngi-sp-radar-a"><i /><i /><i /></span>
                <span className="ngi-sp-radar ngi-sp-radar-b"><i /><i /><i /></span>
                <span className="ngi-sp-radar ngi-sp-radar-c"><i /><i /><i /></span>

                <svg className="ngi-sp-waves" viewBox="0 0 1440 240" preserveAspectRatio="none" focusable="false">
                    <path className="ngi-sp-wave ngi-sp-wave-1" d={WAVE_SLOW} />
                    <path className="ngi-sp-wave ngi-sp-wave-2" d={WAVE_FAST} />
                </svg>
            </div>

            <div className="ngi-sp-container">
                <div className="ngi-section-title">
                    <h2>Selection <span>Process</span></h2>
                    <p>{multi ? 'Every drive that is open right now — pick one to see each stage it puts you through, then register.' : 'Every stage, start to finish — exactly what each one asks of you.'}</p>
                </div>

                <ProcessShowcase
                    processes={list}
                    active={active}
                    onPick={(i) => { setActive(i); setActiveIdx(-1); }}
                    onRegister={setRegistering}
                    onOpen={(p, start) => setViewing({ process: p, start })}
                />

                <div className="ngi-sp-meta" role="list">
                    <span role="listitem"><strong>{process.counts.stages}</strong> {process.counts.stages === 1 ? 'Stage' : 'Stages'}</span>
                    {process.counts.rounds > 0 && (<>
                        <i aria-hidden="true" />
                        <span role="listitem"><strong>{process.counts.rounds}</strong> Assessment {process.counts.rounds === 1 ? 'Round' : 'Rounds'}</span>
                    </>)}
                    {process.counts.gates > 0 && (<>
                        <i aria-hidden="true" />
                        <span role="listitem"><strong>{process.counts.gates}</strong> Shortlisting {process.counts.gates === 1 ? 'Gate' : 'Gates'}</span>
                    </>)}
                </div>

                {/* useScroll binds to railRef once, so the ref sits on this stable
                    wrapper; the rail inside remounts when the process changes. */}
                <div className="ngi-sp-rail-wrap" ref={railRef}>
                <AnimatePresence mode="wait" initial={false}>
                <motion.div
                    key={process.key}
                    className="ngi-sp-rail"
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                >
                    {/* The funnel itself: a tapering wash behind the cards. Purely
                        decorative — the narrowing is also carried by the card insets,
                        so nothing is lost if this does not paint. */}
                    <div className="ngi-sp-funnel" aria-hidden="true" />

                    <div className="ngi-sp-spine" aria-hidden="true">
                        {/* Height is scroll-linked. Under prefers-reduced-motion
                            framer-motion freezes this at 0%, so the stylesheet
                            forces it to full — see the rule on this class. The
                            comet head is a ::after on the fill, so it rides the
                            bottom edge for free. */}
                        <motion.span className="ngi-sp-spine-fill" style={{ height: fillHeight }} />
                    </div>

                    <ol className="ngi-sp-list">
                        {steps.map((s, i) => (
                            <li
                                key={s.id}
                                className={[
                                    'ngi-sp-item',
                                    `tier-${s.tier}`,
                                    s.gate ? 'has-gate' : '',
                                    s.accent ? 'is-accent' : '',
                                    s.isFinal ? 'is-final' : '',
                                    activeIdx === i ? 'is-inview' : ''
                                ].filter(Boolean).join(' ')}
                            >
                                {s.gate && (
                                    <motion.p className="ngi-sp-gate" {...reveal()} viewport={{ once: true, amount: 0.6 }}>
                                        <IconGate />
                                        <span>{s.gate}</span>
                                    </motion.p>
                                )}

                                <motion.div
                                    className="ngi-sp-row"
                                    ref={(el) => { rowRefs.current[i] = el; }}
                                    {...reveal()}
                                    viewport={{ once: true, amount: 0.25 }}
                                >
                                    <span className="ngi-sp-node" aria-hidden="true">
                                        <span className="ngi-sp-node-icon"><SelectionIcon icon={s.icon} /></span>
                                        <span className="ngi-sp-node-step">{s.step}</span>
                                    </span>

                                    <article className="ngi-sp-card">
                                        <header className={`ngi-sp-card-head${s.results && process.id ? (s.isFinal ? ' has-results is-final' : ' has-results') : ''}`}>
                                            <div className="ngi-sp-card-head-text">
                                                {s.kicker && <span className="ngi-sp-kicker">{s.kicker}</span>}
                                                <h3 className="ngi-sp-title">
                                                    <span className="ngi-sp-title-step">{s.step}</span>
                                                    {s.title}
                                                </h3>
                                            </div>
                                            {/* The shortlist of this stage, once the admin has announced it.
                                                On the FINAL stage it is the selection itself: the button reads
                                                "Selected Students" and the list opens with confetti
                                                (stage-results.jsx). Only the final stage does this. */}
                                            {s.results && process.id && (
                                                <button
                                                    type="button"
                                                    className={`ngi-sp-results-btn${s.isFinal ? ' is-final' : ''}`}
                                                    onClick={() => setResults({ processId: process.id, processName: process.name, step: s })}
                                                    aria-haspopup="dialog"
                                                    aria-label={s.isFinal
                                                        ? `Selected students of ${process.name} — ${s.results.count} selected`
                                                        : `Results of ${s.title} — ${s.results.count} shortlisted`}
                                                >
                                                    <span className="ngi-sp-results-icon" aria-hidden="true"><IconResults /></span>
                                                    <span>{s.isFinal ? 'Selected Students' : 'Results'}</span>
                                                    {s.results.count > 0 && <b aria-hidden="true">{s.results.count.toLocaleString('en-IN')}</b>}
                                                </button>
                                            )}
                                        </header>

                                        {s.badges && (
                                            <ul className="ngi-sp-badges">
                                                {s.badges.map((b, j) => (
                                                    <li key={`${b.label}-${j}`} className={b.tone ? `is-${b.tone}` : undefined}>
                                                        <small>{b.label}</small>
                                                        <strong>{b.value}</strong>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}

                                        {s.summary && <p className="ngi-sp-summary">{s.summary}</p>}

                                        {s.chips && (
                                            <div className="ngi-sp-chips">
                                                <span className="ngi-sp-chips-label">{s.chipsLabel}</span>
                                                <ul>
                                                    {s.chips.map((c) => <li key={c}>{c}</li>)}
                                                </ul>
                                            </div>
                                        )}

                                        {s.note && (
                                            <p className="ngi-sp-note">
                                                <svg viewBox="0 0 24 24" width="15" height="15" {...{ fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }} aria-hidden="true">
                                                    <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />
                                                </svg>
                                                <span>{s.note}</span>
                                            </p>
                                        )}

                                        {s.channels && (
                                            <ul className="ngi-sp-channels" aria-label="How this reaches you">
                                                {s.channels.map((c) => <li key={c}>{c}</li>)}
                                            </ul>
                                        )}

                                        {s.outcome && (
                                            <p className="ngi-sp-outcome">
                                                <svg viewBox="0 0 24 24" width="15" height="15" {...{ fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' }} aria-hidden="true">
                                                    <path d="m5 13 4 4L19 7" />
                                                </svg>
                                                <span>{s.outcome}</span>
                                            </p>
                                        )}
                                    </article>
                                </motion.div>
                            </li>
                        ))}
                    </ol>
                </motion.div>
                </AnimatePresence>
                </div>

                {/* The finish line of the funnel: register for the process just read. */}
                <RegisterCta process={process} onRegister={setRegistering} />
            </div>

            {registering && (
                <ProcessRegisterModal process={registering} onClose={() => setRegistering(null)} />
            )}
            <AnimatePresence>
                {results && (
                    <StageResults
                        key={`${results.processId}/${results.step.id}`}
                        processId={results.processId}
                        processName={results.processName}
                        step={results.step}
                        final={Boolean(results.step.isFinal)}
                        onClose={() => setResults(null)}
                    />
                )}
            </AnimatePresence>
            {viewing && (
                <AttachmentViewer
                    processName={viewing.process.name}
                    attachments={viewing.process.attachments}
                    start={viewing.start}
                    onClose={() => setViewing(null)}
                />
            )}
        </section>
    );
};

export default SelectionProcess;
