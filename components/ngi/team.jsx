'use client'
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import defaultTeam, { builtInTeam, withAccents } from './team-data';

// The team to show, in order: everyone from the database (Admin → Team) plus
// any built-in member (team-data.js) not yet copied into it. `builtinIds` are
// the built-in members the database already owns, so an edit, hide, delete or
// reorder made in the admin is never overridden by the built-in file.
function mergeTeam(fromDb, builtinIds = []) {
    const db = (fromDb || []).filter((m) => m && m.id && m.name && m.photo);
    const owned = new Set([...builtinIds, ...db.map((m) => m.id)]);
    return withAccents([...db, ...builtInTeam.filter((m) => !owned.has(m.id))]);
}

// Renders a role string in the uppercase pill while preserving the exact casing
// of specific brand terms (e.g. "DevOps") that must not be flattened to all-caps.
const CASE_EXACT_TERMS = ['DevOps'];

// Members whose uniform photo hasn't been supplied yet fall back to a branded
// initials avatar so the card never shows a broken-image icon. Built once per
// name and cached. Sized to the same stage the real cutout PNGs occupy.
const PLACEHOLDER_AVATAR_CACHE = {};
function placeholderAvatar(name) {
    if (PLACEHOLDER_AVATAR_CACHE[name]) return PLACEHOLDER_AVATAR_CACHE[name];
    const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480">
        <defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#f4a99f"/><stop offset="1" stop-color="#e2544c"/>
        </linearGradient></defs>
        <rect width="400" height="480" rx="28" fill="url(#pg)" opacity="0.12"/>
        <circle cx="200" cy="196" r="98" fill="url(#pg)"/>
        <text x="200" y="196" dy="0.35em" text-anchor="middle" font-family="Poppins, Segoe UI, Arial, sans-serif" font-size="80" font-weight="700" fill="#ffffff">${initials}</text>
        <text x="200" y="332" text-anchor="middle" font-family="Poppins, Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" letter-spacing="0.5" fill="#e2544c">Photo coming soon</text>
    </svg>`;
    const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    PLACEHOLDER_AVATAR_CACHE[name] = uri;
    return uri;
}

function RoleText({ role }) {
    const parts = role.split(new RegExp(`(${CASE_EXACT_TERMS.join('|')})`, 'g'));
    return parts.map((part, i) =>
        CASE_EXACT_TERMS.includes(part)
            ? <span key={i} className="ngi-tt-exact">{part}</span>
            : <React.Fragment key={i}>{part}</React.Fragment>
    );
}

// The spotlight opens on this member (by id), then continues in the admin's
// order (wrapping round to the start of the list after the last member).
const FIRST_MEMBER_ID = 'sudhir';
const firstIndexIn = (list) => Math.max(0, list.findIndex((m) => m.id === FIRST_MEMBER_ID));

// Shown only if every member has been hidden or removed in Admin → Website →
// Meet the Team, keeping the "Our Team" nav and footer links pointing at something.
function TeamEmpty() {
    return (
        <div className="ngi-team-empty">
            <span className="ngi-team-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="8" r="3.2" />
                    <path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
                    <circle cx="17" cy="9" r="2.4" />
                    <path d="M15.6 14.2c2.3-.3 4.3 1.1 4.9 4.3" />
                </svg>
            </span>
            <h3>Our team is coming together</h3>
            <p>Meet the trainers and mentors behind the NGI programs here soon.</p>
        </div>
    );
}

const Team = () => {
    const [teamData, setTeamData] = useState(defaultTeam);
    // "still asking /api/team" (hold the space) vs "asked, and there is no one"
    // (empty state). Starts settled when there is a built-in team to show.
    const [loaded, setLoaded] = useState(defaultTeam.length > 0);
    const [currentIndex, setCurrentIndex] = useState(() => firstIndexIn(defaultTeam));
    const [direction, setDirection] = useState(1);
    const [isPaused, setIsPaused] = useState(false);
    const [isOpeningPortfolio, setIsOpeningPortfolio] = useState(false);
    const [comingSoonMember, setComingSoonMember] = useState(null);
    const reduceMotion = useReducedMotion();

    // Open a member's portfolio in the same tab behind a short branded fade so the
    // jump doesn't feel abrupt. Modified clicks (Ctrl/Cmd/middle) keep the browser's
    // native "open in new tab"; reduced-motion users navigate immediately.
    const openPortfolio = (e, url) => {
        if (!url) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        if (reduceMotion) return; // let the <a href> navigate normally
        e.preventDefault();
        setIsOpeningPortfolio(true);
        window.setTimeout(() => { window.location.href = url; }, 520);
    };

    // Members whose portfolio isn't ready yet show a gentle "coming soon" toast that
    // auto-fades, instead of a dead link. Keyed by member id so switching cards clears it.
    // `what` is the link that isn't ready yet ("Portfolio" or "LinkedIn profile").
    const showComingSoon = (e, member, what = 'Portfolio') => {
        e.preventDefault();
        setComingSoonMember({ id: member.id, what });
    };

    // Auto-dismiss the coming-soon toast after a short beat.
    useEffect(() => {
        if (!comingSoonMember) return undefined;
        const t = window.setTimeout(() => setComingSoonMember(null), 2600);
        return () => window.clearTimeout(t);
    }, [comingSoonMember]);

    // When a portfolio opens we navigate away with the overlay showing. The browser's
    // back-forward cache can freeze this page in that state and restore it on "Back"
    // (pageshow fires with persisted=true) — leaving the overlay stuck until a reload.
    // Clearing it on pageshow (and when the tab becomes visible again) unsticks it.
    useEffect(() => {
        const clearOverlay = () => setIsOpeningPortfolio(false);
        const onVisible = () => { if (document.visibilityState === 'visible') clearOverlay(); };
        window.addEventListener('pageshow', clearOverlay);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.removeEventListener('pageshow', clearOverlay);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, []);

    // Load the team managed in Admin → Team. Keep whoever is on screen selected
    // (by id), so a reordered or updated list never jumps to another person.
    const listRef = useRef(teamData);
    const indexRef = useRef(currentIndex);
    listRef.current = teamData;
    indexRef.current = currentIndex;
    useEffect(() => {
        let cancelled = false;
        fetch('/api/team')
            .then((res) => (res.ok ? res.json() : null))
            .then((json) => {
                if (cancelled || !json?.success) return;
                const merged = mergeTeam(json.members, json.builtinIds);
                if (!merged.length) return;
                const currentId = listRef.current[indexRef.current]?.id;
                const at = merged.findIndex((m) => m.id === currentId);
                setTeamData(merged);
                setCurrentIndex(at >= 0 ? at : firstIndexIn(merged));
            })
            .catch(() => { /* the built-in team still shows */ })
            .finally(() => { if (!cancelled) setLoaded(true); });
        return () => { cancelled = true; };
    }, []);

    const n = teamData.length;
    const activeMember = teamData[Math.min(currentIndex, n - 1)];
    // PDFs are treated as downloads by mobile Chrome, and a download fired from our
    // delayed JS navigation gets blocked ("blocked by Chrome"). So PDFs open natively
    // in a new tab (a real user gesture); HTML keeps the smooth same-tab transition.
    const portfolioIsPdf = /\.pdf(\?|#|$)/i.test(activeMember?.portfolio || '');

    const goToNext = useCallback(() => {
        if (teamData.length < 2) return;
        setDirection(1);
        setCurrentIndex((prev) => (prev + 1) % teamData.length);
    }, [teamData.length]);

    const goToPrev = useCallback(() => {
        if (teamData.length < 2) return;
        setDirection(-1);
        setCurrentIndex((prev) => (prev - 1 + teamData.length) % teamData.length);
    }, [teamData.length]);

    // With 15 members the avatar pills sit in one horizontally scrolling row.
    // Keep the active pill in view as the carousel advances. This scrolls the
    // row itself only, never the page.
    const avatarsNavRef = useRef(null);
    useEffect(() => {
        const nav = avatarsNavRef.current;
        const pill = nav?.children[currentIndex];
        if (!nav || !pill) return;
        // Measure against the row itself (offsetLeft would be relative to the card).
        const pillLeft = pill.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
        const target = pillLeft - (nav.clientWidth - pill.offsetWidth) / 2;
        nav.scrollTo({ left: Math.max(0, target), behavior: reduceMotion ? 'auto' : 'smooth' });
    }, [currentIndex, reduceMotion]);

    const selectMember = (index) => {
        setDirection(index > currentIndex ? 1 : -1);
        setCurrentIndex(index);
    };

    // Only auto-advance while the team section is on screen. Otherwise the
    // spotlight would keep rotating while the visitor is still higher up the
    // page, and they would arrive part-way through the team instead of at the
    // first member.
    const sectionRef = useRef(null);
    const [inView, setInView] = useState(false);
    useEffect(() => {
        const el = sectionRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return undefined; }
        const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    // Auto-advance every 5 seconds while visible and not paused
    useEffect(() => {
        if (isPaused || !inView || n < 2) return undefined;
        const timer = setInterval(() => {
            goToNext();
        }, 5000);
        return () => clearInterval(timer);
    }, [isPaused, inView, n, goToNext]);

    return (
        <section id="team" className="ngi-team" ref={sectionRef}>
            <div className="ngi-team-container">
                {/* Section Title */}
                <div className="ngi-section-title" data-sal="slide-up" data-sal-delay="100" data-sal-duration="800">
                    <h2>Meet the <span>Team</span></h2>
                    <p>
                        Passionate educators and industry practitioners shaping the next generation of engineers 
                        through hands-on mentorship, enterprise platforms, and competitive coding mastery.
                    </p>
                </div>

                {!activeMember ? (
                    loaded ? <TeamEmpty /> : <div className="ngi-team-pending" aria-hidden="true" />
                ) : (
                /* Main Spotlight Showcase */
                <div 
                    className="ngi-team-spotlight-wrapper"
                    onMouseEnter={() => setIsPaused(true)}
                    onMouseLeave={() => setIsPaused(false)}
                    onFocus={() => setIsPaused(true)}
                    onBlur={() => setIsPaused(false)}
                >
                    <div className="ngi-team-spotlight-card">
                        {/* LEFT COLUMN: Cutout Image with Ambient Glow */}
                        <div className="ngi-team-left-visual">
                            {/* Glowing radial ambient backdrop */}
                            <div 
                                className="ngi-team-aura-glow"
                                style={{ background: activeMember.accentColor }}
                                aria-hidden="true"
                            />

                            <div className="ngi-team-image-stage">
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.div
                                        key={activeMember.id}
                                        className="ngi-team-photo-container"
                                        initial={reduceMotion ? false : { opacity: 0, scale: 0.94, x: direction * -30 }}
                                        animate={{ opacity: 1, scale: 1, x: 0 }}
                                        exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96, x: direction * 30 }}
                                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                                    >
                                        <img
                                            src={activeMember.photo}
                                            alt={activeMember.name}
                                            className="ngi-team-cutout-img"
                                            onError={(e) => {
                                                if (e.currentTarget.dataset.fallback) return;
                                                e.currentTarget.dataset.fallback = '1';
                                                e.currentTarget.src = placeholderAvatar(activeMember.name);
                                            }}
                                        />
                                    </motion.div>
                                </AnimatePresence>
                            </div>

                            {/* Prev / counter / next — floats on the image's top-right
                                corner across all breakpoints (desktop, tablet & mobile). */}
                            <div className="ngi-team-nav-arrows">
                                <button
                                    type="button"
                                    className="ngi-team-arrow-btn"
                                    onClick={goToPrev}
                                    aria-label="Previous trainer"
                                >
                                    ‹
                                </button>
                                <span className="ngi-team-counter">
                                    {String(currentIndex + 1).padStart(2, '0')} <small>/ {String(teamData.length).padStart(2, '0')}</small>
                                </span>
                                <button
                                    type="button"
                                    className="ngi-team-arrow-btn"
                                    onClick={goToNext}
                                    aria-label="Next trainer"
                                >
                                    ›
                                </button>
                            </div>
                        </div>

                        {/* RIGHT COLUMN: Trainer Profile, Highlights & Skill Points */}
                        <div className="ngi-team-right-info">
                            <AnimatePresence mode="wait" initial={false}>
                                <motion.div
                                    key={activeMember.id}
                                    className="ngi-team-info-content"
                                    style={{
                                        '--member-accent': activeMember.accentColor,
                                        '--member-accent-bg': activeMember.accentBg,
                                    }}
                                    initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={reduceMotion ? undefined : { opacity: 0, y: -18 }}
                                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                                >
                                    {/* Name, Role & LinkedIn */}
                                    <div className="ngi-team-identity">
                                        <div className="ngi-team-identity-text">
                                            <h3 className="ngi-team-member-name">{activeMember.name}</h3>
                                            <span className="ngi-team-role-pill"><RoleText role={activeMember.role} /></span>
                                        </div>

                                        <div className="ngi-team-links">
                                            {/* Shown for every member. Without a URL yet, it shows the
                                                "coming soon" toast instead of a dead link. */}
                                            {(
                                                <a
                                                    href={activeMember.linkedin || '#'}
                                                    {...(activeMember.linkedin
                                                        ? { target: '_blank', rel: 'noopener noreferrer' }
                                                        : { onClick: (e) => showComingSoon(e, activeMember, 'LinkedIn profile') })}
                                                    className="ngi-team-linkedin-btn"
                                                    aria-label={activeMember.linkedin
                                                        ? `Connect with ${activeMember.name} on LinkedIn`
                                                        : `${activeMember.name}'s LinkedIn profile — coming soon`}
                                                    title={`${activeMember.name} on LinkedIn`}
                                                >
                                                    <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true">
                                                        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.64a1.5 1.5 0 0 0-1.5 1.5 1.5 1.5 0 0 0 1.5 1.5 1.5 1.5 0 0 0 1.5-1.5 1.5 1.5 0 0 0-1.5-1.5Z" />
                                                    </svg>
                                                </a>
                                            )}

                                            {(activeMember.portfolio || activeMember.portfolioComingSoon) && (
                                                <a
                                                    href={activeMember.portfolio || '#'}
                                                    {...(activeMember.portfolioComingSoon
                                                        ? { onClick: (e) => showComingSoon(e, activeMember) }
                                                        : portfolioIsPdf
                                                            ? { target: '_blank', rel: 'noopener noreferrer' }
                                                            : { onClick: (e) => openPortfolio(e, activeMember.portfolio) })}
                                                    className="ngi-team-portfolio-btn"
                                                    aria-label={activeMember.portfolioComingSoon
                                                        ? `${activeMember.name}'s digital portfolio — coming soon`
                                                        : `Open ${activeMember.name}'s digital portfolio`}
                                                    title={activeMember.portfolioComingSoon
                                                        ? `${activeMember.name} — Portfolio coming soon`
                                                        : `${activeMember.name} — Digital Portfolio`}
                                                >
                                                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                        <circle cx="12" cy="12" r="9" />
                                                        <path d="M3.6 9h16.8M3.6 15h16.8" />
                                                        <path d="M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
                                                    </svg>
                                                    <span>Portfolio</span>
                                                    <svg className="ngi-team-portfolio-arrow" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                        <path d="M7 17 17 7M8 7h9v9" />
                                                    </svg>
                                                </a>
                                            )}
                                        </div>

                                        <AnimatePresence>
                                            {comingSoonMember?.id === activeMember.id && (
                                                <motion.div
                                                    className="ngi-team-comingsoon-toast"
                                                    role="status"
                                                    aria-live="polite"
                                                    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                                                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                                                >
                                                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                        <circle cx="12" cy="12" r="9" />
                                                        <path d="M12 7v5l3 2" />
                                                    </svg>
                                                    <span>{comingSoonMember.what} will be updated soon</span>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    {/* Tagline */}
                                    <p className="ngi-team-member-tagline">{activeMember.tagline}</p>

                                    {/* Skill Highlights */}
                                    <div className="ngi-team-highlights-box">
                                        <span className="ngi-team-highlights-label">
                                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                            </svg>
                                            Key Highlights
                                        </span>
                                        <ul className="ngi-team-points-list">
                                            {activeMember.highlights.map((point, pIdx) => (
                                                <li key={pIdx}>
                                                    <span className="ngi-team-check-icon">
                                                        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6">
                                                            <polyline points="3 8 6.5 11.5 13 4" />
                                                        </svg>
                                                    </span>
                                                    <span>{point}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    {/* Skills / Tech Tags */}
                                    {activeMember.tags?.length > 0 && (
                                        <div className="ngi-team-tags-row">
                                            {activeMember.tags.map((tag, tIdx) => (
                                                <span key={tIdx} className="ngi-team-tag-pill">
                                                    {tag}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </motion.div>
                            </AnimatePresence>

                            {/* BOTTOM CONTROLS & AVATAR THUMBNAIL SELECTOR */}
                            <div className="ngi-team-bottom-controls">
                                {/* Thumbnail Avatars */}
                                <div className="ngi-team-avatars-nav" role="tablist" aria-label="Team members" ref={avatarsNavRef}>
                                    {teamData.map((member, idx) => (
                                        <button
                                            key={member.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={idx === currentIndex}
                                            className={`ngi-team-avatar-thumb-btn ${idx === currentIndex ? 'active' : ''}`}
                                            onClick={() => selectMember(idx)}
                                            title={member.name}
                                        >
                                            <img
                                                src={member.photo}
                                                alt={member.name}
                                                onError={(e) => {
                                                    if (e.currentTarget.dataset.fallback) return;
                                                    e.currentTarget.dataset.fallback = '1';
                                                    e.currentTarget.src = placeholderAvatar(member.name);
                                                }}
                                            />
                                            <span className="ngi-team-avatar-thumb-label">{member.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                )}
            </div>

            {isOpeningPortfolio && (
                <div className="ngi-portfolio-transition" role="status" aria-live="polite">
                    <div className="ngi-portfolio-transition-card">
                        <span className="ngi-portfolio-spinner" aria-hidden="true" />
                        <span className="ngi-portfolio-transition-text">Opening portfolio…</span>
                    </div>
                </div>
            )}
        </section>
    );
};

export default Team;
