'use client'
import React, { useState, useEffect } from 'react';
import Slider from 'react-slick';
import { withOrdinalSup } from './ordinal';
import ProgramDetailModal from './program-detail-modal';

// Custom Prev Arrow for Slick Carousel
function PrevArrow(props) {
    const { className, style, onClick } = props;
    return (
        <button
            type="button"
            className="ngi-slick-arrow ngi-slick-prev"
            style={{ ...style }}
            onClick={onClick}
            aria-label="Previous Program"
        >
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
            </svg>
        </button>
    );
}

// Custom Next Arrow for Slick Carousel
function NextArrow(props) {
    const { className, style, onClick } = props;
    return (
        <button
            type="button"
            className="ngi-slick-arrow ngi-slick-next"
            style={{ ...style }}
            onClick={onClick}
            aria-label="Next Program"
        >
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 6l6 6-6 6" />
            </svg>
        </button>
    );
}

// Resolve how many cards to show for a given viewport width.
// 1 card on phones, 2 on tablets, 3 on desktop.
const getSlidesToShow = (width) => {
    if (width <= 767) return 1;
    if (width <= 1199) return 2;
    return 3;
};

// `programs` comes from the catalogue (Admin → Programs & Courses), already in
// the shape this component was written for — see toSiteProgram in
// lib/catalog-view.js. Hidden programmes are skipped here.
const Programs = ({ programs = [], onOpenRegister }) => {
    const programsData = programs.filter((p) => p.visible !== false);
    const [selectedProgram, setSelectedProgram] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    // Drive slidesToShow from the real viewport width ourselves.
    // react-slick's built-in `responsive` only reacts to matchMedia *change*
    // events and never checks the initial match on mount, so on a direct
    // mobile page load it stays stuck on the desktop default (3 cards).
    // SSR-safe: start at desktop default, then correct on mount (no hydration mismatch).
    const [slidesToShow, setSlidesToShow] = useState(3);

    useEffect(() => {
        const updateSlides = () => setSlidesToShow(getSlidesToShow(window.innerWidth));
        updateSlides(); // run immediately on mount — this is the piece slick misses
        window.addEventListener('resize', updateSlides);
        return () => window.removeEventListener('resize', updateSlides);
    }, []);

    const handleOpenProgram = (program) => {
        setSelectedProgram(program);
        setIsModalOpen(true);
    };

    const handleCloseProgram = () => {
        setIsModalOpen(false);
        setSelectedProgram(null);
    };

    // Open the registration form straight onto this program's intake.
    const handleRegister = (program) => {
        if (onOpenRegister) onOpenRegister(program.registrationKey || program.id);
    };

    // Slick Carousel settings — slidesToShow is computed above, not via `responsive`.
    const sliderSettings = {
        dots: false,
        infinite: true,
        speed: 500,
        slidesToShow,
        slidesToScroll: 1,
        autoplay: true,
        autoplaySpeed: 4500,
        pauseOnHover: true,
        pauseOnFocus: true,
        swipe: true,
        swipeToSlide: true,
        touchThreshold: 12,
        arrows: true,
        prevArrow: <PrevArrow />,
        nextArrow: <NextArrow />,
    };

    return (
        <section id="programs" className="ngi-programs">
            <div className="ngi-programs-container">
                {/* Section Header */}
                <div className="ngi-section-title" data-sal="slide-up" data-sal-delay="100" data-sal-duration="800">
                    <h2>Programs We <span>Offer</span></h2>
                    <p>
                        Comprehensive engineering curriculums tailored from foundational coding in first year 
                        to advanced competitive programming and modern AI-powered systems.
                    </p>
                </div>

                {/* 5-Card Slick Carousel */}
                <div className="ngi-programs-carousel-wrapper">
                    {/* key={slidesToShow} forces a clean remount when the breakpoint
                        changes so react-slick re-measures the track from scratch —
                        without it, slick keeps the stale SSR (3-up) slide width and
                        overflows the viewport on mobile. */}
                    {/* slick needs more slides than it shows to loop; with fewer,
                        `infinite` would clone them into duplicates. */}
                    <Slider key={slidesToShow} {...sliderSettings} infinite={programsData.length > slidesToShow}>
                        {programsData.map((program) => (
                            <div key={program.id} className="ngi-program-slide-item">
                                <div className={`ngi-program-card ${program.id} ${program.registrationsOpen ? 'is-open' : ''}`}>
                                    {/* Full-width Top Logo Banner */}
                                    <div className="ngi-program-banner-wrapper">
                                        <img 
                                            src={program.banner} 
                                            alt={`${program.name} Banner`} 
                                            className="ngi-program-banner-img"
                                        />
                                        {/* Status badge (left) and year pill (right) share one
                                            row, so a long year label can never collide with the
                                            badge on a narrow card. */}
                                        <div className="ngi-program-banner-top">
                                            {program.registrationsClosed && (
                                                <span className="ngi-program-closed-badge">
                                                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                        <rect x="4" y="10" width="16" height="10" rx="2" />
                                                        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                                                    </svg>
                                                    Registrations Closed
                                                </span>
                                            )}
                                            {/* Live intake: a green badge-button on the banner that opens
                                                the form directly on this program (mirrors the closed badge). */}
                                            {program.registrationsOpen && (
                                                <button
                                                    type="button"
                                                    className="ngi-program-open-badge"
                                                    onClick={() => handleRegister(program)}
                                                    aria-label={`Registrations are open now for ${program.name} — register`}
                                                >
                                                    <span className="ngi-program-open-dot" aria-hidden="true" />
                                                    <span className="ngi-program-open-text">Registrations are open now</span>
                                                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                        <path d="M5 12h14M13 6l6 6-6 6" />
                                                    </svg>
                                                </button>
                                            )}
                                            <span className="ngi-program-year-pill">{program.year}</span>
                                        </div>
                                    </div>

                                    {/* Card Content Body */}
                                    <div className="ngi-program-card-body">
                                        {program.tagline && (
                                            <span className="ngi-program-tagline">{program.tagline}</span>
                                        )}
                                        <p className="ngi-program-desc">{program.description}</p>

                                        {/* Action Buttons — an open intake gets a Register CTA beside the syllabus link */}
                                        <div className={`ngi-program-card-footer ${program.registrationsOpen ? 'is-dual' : ''}`}>
                                            {program.registrationsOpen && (
                                                <button
                                                    type="button"
                                                    className="ngi-program-btn ngi-program-btn--register"
                                                    onClick={() => handleRegister(program)}
                                                >
                                                    Register Now <span>→</span>
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="ngi-program-btn"
                                                onClick={() => handleOpenProgram(program)}
                                            >
                                                Explore Syllabus <span>→</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </Slider>
                </div>
            </div>

            {/* In-depth Program & Syllabus Modal */}
            <ProgramDetailModal
                program={selectedProgram}
                isOpen={isModalOpen}
                onClose={handleCloseProgram}
            />
        </section>
    );
};

export default Programs;
