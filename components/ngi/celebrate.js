'use client';

// The confetti that opens the FINAL stage's list ("Selected Students") —
// stage-results.jsx calls celebrate() when that list opens. Only the final
// stage celebrates: every earlier stage is a shortlist, not a selection.
//
// Drawn by canvas-confetti on our own full-screen canvas rather than the
// library's default one, because the default sits at z-index 100 — under the
// results overlay (2200), so the confetti would fall behind the blur. Ours sits
// just above the overlay and never takes a click (pointer-events: none), so
// the list can be scrolled and closed while it is still falling (closing the
// list lets it finish falling rather than cutting it off mid-air).
//
// Colours are read from the theme tokens at the moment it fires (§8.4: no
// hex in components) — the canvas needs real colour values, and
// getComputedStyle hands back exactly what _ngi-theme.scss defines.
//
// The library is imported on the first celebration only, so no visitor who
// never opens the final list downloads it.

const TOKENS = [
    '--ngi-primary',
    '--ngi-secondary',
    '--ngi-tertiary',
    '--ngi-star',
    '--ngi-success',
    '--ngi-extra-sky',
    '--ngi-extra-purple',
    '--ngi-extra-pink',
];

let canvas = null;
let fire = null;
const timers = new Set();

function themeColours() {
    const css = getComputedStyle(document.documentElement);
    const colours = TOKENS.map((t) => css.getPropertyValue(t).trim()).filter((c) => /^#[0-9a-f]{3,8}$/i.test(c));
    return colours.length ? colours : undefined; // undefined → the library's own palette
}

async function getFire() {
    if (fire && canvas?.isConnected) return fire;
    const { default: confetti } = await import('canvas-confetti');
    canvas = document.createElement('canvas');
    canvas.className = 'ngi-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    // useWorker: the particles are drawn off the main thread where supported,
    // so the list's entrance animation is not starved while they fly.
    fire = confetti.create(canvas, { resize: true, useWorker: true });
    return fire;
}

const later = (ms, fn) => {
    const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms);
    timers.add(t);
};

/**
 * One celebration, about three seconds long:
 *   0 ms     two cannons from the bottom corners, aimed across the screen
 *   0 ms     a burst from the middle, with a few gold stars in it
 *   ~250 ms  1.8 s of streamers from both sides, so it keeps raining while
 *            the list arrives
 * Fewer particles on a phone: the same look without dropping frames.
 * Does nothing under prefers-reduced-motion.
 */
export async function celebrate() {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let shoot;
    try { shoot = await getFire(); } catch { return; } // the effect is a garnish — never let it break the list
    const colors = themeColours();
    const small = window.innerWidth < 640;
    const k = small ? 0.55 : 1;
    const base = { colors, disableForReducedMotion: true };

    // The cannons.
    shoot({ ...base, particleCount: Math.round(140 * k), angle: 60, spread: 62, startVelocity: small ? 58 : 72, origin: { x: 0, y: 0.92 }, ticks: 320, gravity: 0.95, scalar: 1.05 });
    shoot({ ...base, particleCount: Math.round(140 * k), angle: 120, spread: 62, startVelocity: small ? 58 : 72, origin: { x: 1, y: 0.92 }, ticks: 320, gravity: 0.95, scalar: 1.05 });

    // The burst, and the stars inside it.
    shoot({ ...base, particleCount: Math.round(120 * k), spread: 110, startVelocity: small ? 38 : 48, origin: { x: 0.5, y: 0.42 }, ticks: 260, scalar: 0.95 });
    shoot({ ...base, particleCount: Math.round(26 * k), spread: 140, startVelocity: small ? 30 : 40, origin: { x: 0.5, y: 0.4 }, shapes: ['star'], scalar: 1.5, ticks: 280, colors: colors ? colors.slice(2, 4) : undefined });

    // The streamers.
    const end = Date.now() + 1800;
    const stream = () => {
        shoot({ ...base, particleCount: small ? 2 : 4, angle: 62, spread: 52, startVelocity: small ? 48 : 60, origin: { x: 0, y: 0.7 }, ticks: 260 });
        shoot({ ...base, particleCount: small ? 2 : 4, angle: 118, spread: 52, startVelocity: small ? 48 : 60, origin: { x: 1, y: 0.7 }, ticks: 260 });
        if (Date.now() < end) later(60, stream);
    };
    later(250, stream);
}
