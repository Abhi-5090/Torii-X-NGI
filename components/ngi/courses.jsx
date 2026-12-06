'use client'
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { CatalogIcon } from './catalog-icons';
import ProgramDetailModal from './program-detail-modal';
import { withOrdinalSup } from './ordinal';

// The cards come from the catalogue (Admin → Programs & Courses → Courses):
// `cards` in the shape below (toSiteCourseCard in lib/catalog-view.js), shown
// ones only, in admin order. The hard-coded list that used to live here — and
// the commented-out PARKED_COURSES — moved to courses-data.js, which seeds the
// catalogue and is its fallback.
//
// A card opens the syllabus of ITS OWN course (by key) inside its programme's
// modal. It used to open "position N of the programme's course list", which
// opened the wrong syllabus whenever that list changed.

// How many cards to reveal before "View More" kicks in, per viewport.
// Desktop shows everything (no collapse); mobile/tablet collapse with a
// fixed-height internal scroller.
const getLayout = (width, total) => {
    if (width <= 767) return { count: 3, collapsible: total > 3 };   // mobile: 1 col × 3
    if (width <= 1199) return { count: 4, collapsible: total > 4 };  // tablet: 2 cols × 2 rows
    return { count: total, collapsible: false };                     // desktop: show all
};

const Courses = ({ cards = [], programs = [], coursesByKey = {} }) => {
    const coursesList = cards;
    const [selectedProgram, setSelectedProgram] = useState(null);
    const [modalCourseIndex, setModalCourseIndex] = useState(0);
    const [isModalOpen, setIsModalOpen] = useState(false);

    // Reveal a sliver of the next card when expanded so it's obvious the list
    // now scrolls (a pure scrollbar isn't a strong enough cue on touch).
    const PEEK_PX = 92;

    // View More / View Less state
    const [expanded, setExpanded] = useState(false);
    const [visibleCount, setVisibleCount] = useState(coursesList.length);
    const [collapsible, setCollapsible] = useState(false);
    const [collapsedHeight, setCollapsedHeight] = useState(null);
    const [atBottom, setAtBottom] = useState(false);
    const gridRef = useRef(null);

    // Track viewport → decide how many cards show before collapsing.
    useEffect(() => {
        const apply = () => {
            const { count, collapsible: c } = getLayout(window.innerWidth, coursesList.length);
            setVisibleCount(count);
            setCollapsible(c);
            if (!c) setExpanded(false); // desktop is always fully expanded
        };
        apply();
        window.addEventListener('resize', apply);
        return () => window.removeEventListener('resize', apply);
    }, [coursesList.length]);

    // Measure the exact pixel height of the first `visibleCount` cards. The grid
    // locks to this height so "View More" scrolls the remaining cards inside it
    // instead of growing the section. offsetTop/offsetHeight are layout-based
    // (scroll-independent), and the grid is position:relative so it's the offset
    // parent. Re-runs via ResizeObserver whenever the grid's width changes.
    useEffect(() => {
        const grid = gridRef.current;
        if (!grid) return;
        const measure = () => {
            const cards = grid.querySelectorAll('.ngi-course-card');
            if (!cards.length) return;
            if (visibleCount >= cards.length) { setCollapsedHeight(null); return; }
            const nth = cards[visibleCount - 1];
            const h = nth.offsetTop + nth.offsetHeight;
            setCollapsedHeight(prev => (prev == null || Math.abs(prev - h) > 1 ? h : prev));
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(grid);
        return () => ro.disconnect();
    }, [visibleCount]);

    const toggleExpand = useCallback(() => {
        setExpanded(prev => {
            const next = !prev;
            if (gridRef.current) gridRef.current.scrollTop = 0; // start at the top of the scroller
            setAtBottom(false);
            return next;
        });
    }, []);

    const handleGridScroll = useCallback((e) => {
        const el = e.currentTarget;
        setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
    }, []);

    // Collapsed: exactly N cards. Expanded: N cards + a peek of the next card as
    // a scroll affordance (height only nudges by PEEK_PX, it doesn't grow to fit
    // all cards — the rest live inside the scroller).
    const gridStyle = (collapsible && collapsedHeight != null)
        ? {
            maxHeight: `${expanded ? collapsedHeight + PEEK_PX : collapsedHeight}px`,
            overflowY: expanded ? 'auto' : 'hidden',
        }
        : undefined;

    const remaining = coursesList.length - visibleCount;

    // Open this card's syllabus inside its programme's modal (so the other
    // courses of the programme are one tab away). If the course is not in that
    // programme — or the card names no programme — the modal shows the course
    // on its own under the card's programme label.
    const handleOpenSyllabus = (course) => {
        const program = programs.find((p) => p.id === course.programId);
        const index = program ? program.courses.findIndex((c) => c.id === course.id) : -1;
        if (program && index >= 0) {
            setSelectedProgram(program);
            setModalCourseIndex(index);
            setIsModalOpen(true);
            return;
        }
        const syllabus = coursesByKey[course.id];
        if (!syllabus) return;
        setSelectedProgram({
            ...(program || {}),
            id: program?.id || course.id,
            name: program?.name || course.programName || course.title,
            year: program?.year || course.programYear || '',
            badge: program?.badge || course.categoryLabel,
            themeColor: program?.themeColor || course.accentColor,
            accentBg: program?.accentBg || course.accentBg,
            headerIcon: program?.headerIcon || course.icon,
            whatWeOffer: false,
            courses: [syllabus],
        });
        setModalCourseIndex(0);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setSelectedProgram(null);
    };

    return (
        <>
            <section id="courses" className="ngi-courses">
                {/* Subtle Ambient Glow Blobs */}
                <div className="ngi-courses-glow-blob ngi-courses-glow-1" aria-hidden="true" />
                <div className="ngi-courses-glow-blob ngi-courses-glow-2" aria-hidden="true" />

                <div className="ngi-courses-container">
                    {/* Section Header */}
                    <div className="ngi-section-title" data-sal="slide-up" data-sal-delay="100" data-sal-duration="800">
                        <h2>Courses We <span>Offer</span></h2>
                        {/* Names only what is on the list below it. Full Stack and
                            Flutter were parked 2026-11-03, so the old line —
                            "...advanced competitive programming, full-stack web
                            development and cross-platform mobile engineering." —
                            promised two courses the grid no longer shows. Restore
                            it when those cards come back. */}
                        <p>
                            From C and Python foundations in the first year, through data structures, Java and industry
                            readiness, to AI engineering and placement preparation in the third.
                        </p>
                    </div>

                    {/* Courses Grid — collapses to a fixed-height scroller on mobile/tablet */}
                    <div className="ngi-courses-grid-shell">
                    <div
                        className={`ngi-courses-grid ${collapsible ? 'is-collapsible' : ''} ${expanded ? 'is-expanded' : ''}`}
                        ref={gridRef}
                        style={gridStyle}
                        onScroll={collapsible ? handleGridScroll : undefined}
                    >
                        {coursesList.map((course, idx) => (
                            <div
                                key={course.id}
                                className={`ngi-course-card ${course.featured ? 'is-featured' : ''}`}
                                data-sal="slide-up"
                                data-sal-delay={`${80 + (idx % 3) * 60}`}
                                data-sal-duration="650"
                                style={{
                                    '--card-accent': course.accentColor,
                                    '--card-accent-bg': course.accentBg,
                                    '--card-gradient': course.accentGradient,
                                }}
                            >
                                {/* Top Header Bar */}
                                <div className="ngi-course-card-top">
                                    <span
                                        className="ngi-course-category-pill"
                                        style={{ color: course.accentColor, background: course.accentBg }}
                                    >
                                        {course.categoryLabel}
                                    </span>
                                </div>

                                {/* Icon + Title Area */}
                                <div className="ngi-course-card-head">
                                    <div 
                                        className="ngi-course-icon-wrapper"
                                        style={{ background: course.accentGradient }}
                                    >
                                        <CatalogIcon icon={course.icon} size={28} strokeWidth={2.2} />
                                    </div>
                                    <div className="ngi-course-head-text">
                                        <span className="ngi-course-program-link">
                                            {course.programName} •{' '}
                                            <span className="ngi-course-program-year">{withOrdinalSup(course.programYear)}</span>
                                        </span>
                                        <h3 className="ngi-course-title">{course.title}</h3>
                                    </div>
                                </div>

                                {/* Description */}
                                <p className="ngi-course-desc">{course.description}</p>

                                {/* Highlights */}
                                {course.highlights?.length > 0 && (
                                    <ul className="ngi-course-highlights-list">
                                        {course.highlights.map((item, hIdx) => (
                                            <li key={hIdx}>
                                                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5">
                                                    <polyline points="3 8 6.5 11.5 13 4" />
                                                </svg>
                                                <span>{item}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}

                                {/* Tech Tags */}
                                <div className="ngi-course-tags">
                                    {course.tags.map((tag, tIdx) => (
                                        <span key={tIdx} className="ngi-course-tag-item">
                                            {tag}
                                        </span>
                                    ))}
                                </div>

                                {/* Card Bottom Bar */}
                                <div className="ngi-course-card-footer">
                                    <div className="ngi-course-meta">
                                        <span className="ngi-course-meta-pill">
                                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M12 2 2 7l10 5 10-5-10-5Z" />
                                                <path d="m2 17 10 5 10-5" />
                                                <path d="m2 12 10 5 10-5" />
                                            </svg>
                                            {course.modulesCount}
                                        </span>
                                    </div>
                                    <button 
                                        type="button" 
                                        className="ngi-course-explore-btn"
                                        onClick={() => handleOpenSyllabus(course)}
                                    >
                                        Explore Syllabus <span>→</span>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                        {/* Bottom fade cue — signals more cards below; hides at the end */}
                        {collapsible && expanded && !atBottom && (
                            <div className="ngi-courses-scroll-fade" aria-hidden="true" />
                        )}
                    </div>

                    {/* View More / View Less toggle (mobile & tablet only) */}
                    {collapsible && (
                        <div className="ngi-courses-viewmore-wrap">
                            <button
                                type="button"
                                className="ngi-courses-viewmore-btn"
                                onClick={toggleExpand}
                                aria-expanded={expanded}
                            >
                                <span>{expanded ? 'View Less' : `View More${remaining > 0 ? ` (${remaining})` : ''}`}</span>
                                <svg
                                    className={`ngi-viewmore-chevron ${expanded ? 'is-up' : ''}`}
                                    viewBox="0 0 24 24" width="18" height="18"
                                    fill="none" stroke="currentColor" strokeWidth="2.4"
                                    strokeLinecap="round" strokeLinejoin="round"
                                >
                                    <path d="M6 9l6 6 6-6" />
                                </svg>
                            </button>
                        </div>
                    )}
                </div>
            </section>

            {/* Reusable Program/Course Detail Modal */}
            <ProgramDetailModal
                program={selectedProgram}
                isOpen={isModalOpen}
                onClose={handleCloseModal}
                initialCourseIndex={modalCourseIndex}
                initialView="syllabus"
            />
        </>
    );
};

export default Courses;