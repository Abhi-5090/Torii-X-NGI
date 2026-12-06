 'use client';
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import { BUILTIN_HERO } from './who-we-are-data';

// Everything in this section — the headline, the rolling phrase, the
// paragraph, the two buttons, the stats and the gallery — comes from Admin →
// Website → Who We Are (read on the server by app/page.jsx; shape in
// lib/site-view.js toSiteContent). The fallback below is the content in
// who-we-are-data.js, used only if no `hero` prop arrives.
const FALLBACK_HERO = {
	...BUILTIN_HERO,
	slides: BUILTIN_HERO.slides.filter((s) => s.visible).map((s) => ({ key: s.key, title: s.title, caption: s.caption, image: s.image.src })),
};

// "Your Gateway to …": the highlighted phrase rolls every few seconds, the new
// one dropping in from the top while the old one leaves through the bottom.
// Ported unchanged from the NGI × ToriiMinds hero (same timing and easing).
const PHRASE_INTERVAL_MS = 3000;

function RotatingPhrase({ phrases, reduceMotion }) {
	const [index, setIndex] = useState(0);
	useEffect(() => {
		if (reduceMotion || phrases.length < 2) return undefined;
		const timer = window.setInterval(() => setIndex((i) => (i + 1) % phrases.length), PHRASE_INTERVAL_MS);
		return () => window.clearInterval(timer);
	}, [phrases.length, reduceMotion]);

	// One phrase: nothing to roll — plain gradient text, as the hero always was.
	if (phrases.length < 2) return <span>{phrases[0]}</span>;

	const current = phrases[index % phrases.length];
	return (
		<span className="ngi-hero-rotator">
			{/* Every phrase is laid out invisibly in the same cell, so the line always
			    reserves the room of the longest one and the page never jumps. */}
			{phrases.map((p) => <span key={p} className="ngi-hero-rotator-sizer" aria-hidden="true">{p}</span>)}
			<AnimatePresence initial={false}>
				<motion.span
					key={current}
					className="ngi-hero-rotator-word"
					aria-hidden="true"
					initial={{ y: '-105%', opacity: 0 }}
					animate={{ y: '0%', opacity: 1 }}
					exit={{ y: '105%', opacity: 0 }}
					transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], opacity: { duration: 0.5, ease: [0.4, 0, 0.2, 1] } }}
				>
					{current}
				</motion.span>
			</AnimatePresence>
			<span className="sr-only">{phrases.join(', ')}</span>
		</span>
	);
}

export default function WhoWeAre({ hero = FALLBACK_HERO, hiddenSections = [] }) {
	const gallerySlides = hero.slides.length ? hero.slides : FALLBACK_HERO.slides;
	// A button aimed at a section switched off in the admin is dropped rather
	// than left scrolling to nothing.
	const ctas = (hero.ctas || []).filter((c) => c.target === '#contact' || !hiddenSections.includes(c.target.slice(1)));
	const [activeSlide, setActiveSlide] = useState(0);
	const [isPaused, setIsPaused] = useState(false);
	const prefersReduced = useReducedMotion();

	// useReducedMotion() cannot know the visitor's preference during the server
	// render, so it reports false there and (for a visitor who has the setting
	// on) true on the client. The slide `animate` props below are derived from
	// it, which made the server and the first client render disagree about every
	// card's transform — a React hydration mismatch that threw away the
	// server-rendered gallery and rebuilt it, for exactly the visitors least able
	// to absorb a flash of re-layout. Holding the preference back until after
	// mount makes both renders agree; framer-motion skips transform animations
	// under the preference anyway, so the switch costs no travel.
	const [mounted, setMounted] = useState(false);
	useEffect(() => { setMounted(true); }, []);
	const reduceMotion = mounted && prefersReduced;

	useEffect(() => {
		if (isPaused || reduceMotion) return undefined;
		const timer = window.setInterval(() => setActiveSlide((n) => (n + 1) % gallerySlides.length), 3500);
		return () => window.clearInterval(timer);
	}, [isPaused, reduceMotion, gallerySlides.length]);

	// The admin can shorten the gallery while a visitor has the page open.
	const current = gallerySlides[activeSlide] ? activeSlide : 0;

	const getOffset = (index) => {
		let offset = index - current;
		if (offset > gallerySlides.length / 2) offset -= gallerySlides.length;
		if (offset < -gallerySlides.length / 2) offset += gallerySlides.length;
		return offset;
	};

	const moveSlide = (direction) => {
		setActiveSlide((n) => (n + direction + gallerySlides.length) % gallerySlides.length);
	};

	return (
		<section id="who-we-are" className="ngi-hero">
			<div className="ngi-hero-container">
				<div className="ngi-hero-content">
					<img className="ngi-stepin-logo" src="/assets/images/ngi/project-images/about_torii/stepin_rotate_light.gif" alt="Step In" />
					<h1>{hero.lead}<br /><RotatingPhrase phrases={hero.phrases} reduceMotion={reduceMotion} /></h1>
					<p>{hero.paragraph}</p>
					{ctas.length > 0 && (
						<div className="ngi-hero-cta">
							{ctas.map((c, i) => <a key={`${c.target}-${i}`} href={c.target} className={i === 0 ? 'ngi-btn-primary' : 'ngi-btn-outline'}>{c.label}</a>)}
						</div>
					)}
					{hero.stats?.length > 0 && (
						<div className={`ngi-hero-stats is-count-${hero.stats.length}`}>
							{hero.stats.map((st, i) => (
								<React.Fragment key={`${st.label}-${i}`}>
									{i > 0 && <div className="ngi-hero-stat-divider" />}
									<div className="ngi-hero-stat-item">
										<strong>{st.value}</strong>
										<span>{st.label}</span>
									</div>
								</React.Fragment>
							))}
						</div>
					)}
				</div>
				<div className="ngi-hero-visual" onMouseEnter={() => setIsPaused(true)} onMouseLeave={() => setIsPaused(false)} onFocus={() => setIsPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(false); }}>
					<div className="ngi-gallery-heading" aria-live="polite"><AnimatePresence mode="wait" initial={false}><motion.strong key={gallerySlides[current].title} initial={reduceMotion ? false : { opacity: 0, y: 34, scale: 0.82 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -12 }} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 280, damping: 16 }}>{gallerySlides[current].title}</motion.strong></AnimatePresence></div>
					<div className="ngi-gallery-stage-wrapper">
						<div className="ngi-gallery-stage">
							{gallerySlides.map((slide, index) => { const offset = getOffset(index); const distance = Math.abs(offset); const visible = distance <= 2; return <motion.button type="button" key={slide.key} className={`ngi-gallery-card ${index === current ? 'is-active' : ''}`} aria-label={`Show ${slide.title}`} onClick={() => setActiveSlide(index)} initial={false} animate={reduceMotion ? { opacity: index === current ? 1 : 0, x: 0, z: 0, rotateY: 0, scale: index === current ? 1 : 0.9 } : { opacity: visible ? 1 - distance * 0.22 : 0, x: `${offset * 39}%`, z: -distance * 125, rotateY: offset * -38, scale: 1 - distance * 0.1 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} style={{ zIndex: 10 - distance, pointerEvents: visible ? 'auto' : 'none' }}><img src={slide.image} alt={slide.title} /><span className="ngi-gallery-scrim" /><span className="ngi-gallery-description"><strong>{slide.title}</strong><span>{slide.caption}</span></span></motion.button>; })}
						</div>
						<div className="ngi-gallery-arrows">
							<button type="button" className="ngi-gallery-arrow ngi-gallery-arrow-prev" aria-label="Previous gallery image" onClick={(e) => { e.stopPropagation(); moveSlide(-1); }}>‹</button>
							<button type="button" className="ngi-gallery-arrow ngi-gallery-arrow-next" aria-label="Next gallery image" onClick={(e) => { e.stopPropagation(); moveSlide(1); }}>›</button>
						</div>
					</div>
					<div className="ngi-gallery-dots" role="tablist" aria-label="Gallery slides">{gallerySlides.map((slide, index) => <button type="button" role="tab" key={slide.key} className={index === current ? 'is-active' : ''} aria-label={`Show ${slide.title}`} aria-selected={index === current} onClick={() => setActiveSlide(index)} />)}</div>
				</div>
			</div>
		</section>
	);
}
