'use client';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { animate, motion, useReducedMotion } from 'framer-motion';
import { attachmentMeta } from '../../lib/attachment-schema';

// The viewer behind a selection process's attachments (the flyers, photos and
// PDFs an admin adds in Admin → Website; shape in lib/attachment-schema.js).
//
//   one page (a flyer, a 1-page PDF) → shown whole, nothing moves
//   2+ pages                          → a book: drag / swipe a page and it
//                                       turns over its spine; tap a side, the
//                                       arrows or ←/→ turn it too
//
// Wide screens show an open book (two pages side by side; page 1 alone on the
// right like a front cover); narrow screens one page at a time. A page turns
// like paper — its corner lifts and the fold sweeps across the page (see
// FlipBook below).

const ICONS = {
    close: <path d="M6 6l12 12M18 6L6 18" />,
    prev: <path d="M15 5l-7 7 7 7" />,
    next: <path d="M9 5l7 7-7 7" />,
    download: <><path d="M12 4v11M7 10l5 5 5-5" /><path d="M5 20h14" /></>,
    open: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></>,
};
const Icon = ({ name, size = 20 }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The largest w×h of aspect `r` (w/h) that fits in W×H. */
const fit = (W, H, r) => (W / H > r ? { w: Math.floor(H * r), h: Math.floor(H) } : { w: Math.floor(W), h: Math.floor(W / r) });

// ── The book ────────────────────────────────────────────────────────────────
// A page turns the way paper does: a corner lifts and is pulled across, and
// the page folds along a line that moves with it — the front of the page on
// one side of the fold, its back (mirrored across the fold) on the other, the
// next page showing underneath. Drawn on a canvas each frame from one point —
// where the corner is — so the corner stays under the finger while dragging.
//
// Every turn, in either direction, is "the page `lower` turning over": its
// corner travels from C0 = (W, y) (lying flat on the right) to C1 = (-W, y)
// (turned over onto the left). Coordinates: x = 0 is the spine (or the left
// edge of a single page), y = 0 the top of the page.

const TURN_TIME = 0.95; // s — arrow / key / tap
const TURN_EASE = [0.45, 0.05, 0.3, 1];
const SETTLE = { type: 'spring', stiffness: 240, damping: 31, restDelta: 1, restSpeed: 40 };
const LIFT_AUTO = 0.24; // × H — how high the bottom corner rises on an automatic turn
const LIFT_DRAG = 0.12; // × H — the natural lift while dragging (plus the finger's own)

const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

function clampToCircle(p, c, r) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    return d <= r ? p : { x: c.x + (dx / d) * r, y: c.y + (dy / d) * r };
}

/** The corner can only go where a page held at the spine can reach. */
function reach(p, W, H, top) {
    const hinge = { x: 0, y: top ? 0 : H }; // the spine end of the corner's edge
    const far = { x: 0, y: top ? H : 0 };   // the other spine end (the diagonal)
    const D = Math.hypot(W, H);
    let q = p;
    for (let i = 0; i < 3; i += 1) { q = clampToCircle(q, hinge, W); q = clampToCircle(q, far, D); }
    return q;
}

/** Keeps the part of a convex polygon on one side of a line. */
function clipHalf(poly, f, sign) {
    const out = [];
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const fa = sign * f(a);
        const fb = sign * f(b);
        if (fa >= 0) out.push(a);
        if ((fa >= 0) !== (fb >= 0)) {
            const t = fa / (fa - fb);
            out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        }
    }
    return out;
}

/** The fold for corner C0 pulled to P: what stays flat, what lifts, where the flap lies. */
function foldOf(P, C0, W, H) {
    const dx = C0.x - P.x;
    const dy = C0.y - P.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return null;
    const n = { x: dx / d, y: dy / d };            // fold normal, toward the corner
    const m = { x: (C0.x + P.x) / 2, y: (C0.y + P.y) / 2 }; // a point on the fold
    const side = (q) => (q.x - m.x) * n.x + (q.y - m.y) * n.y;
    const rect = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
    const lifted = clipHalf(rect, side, 1);
    const flat = clipHalf(rect, side, -1);
    const reflect = (q) => { const s = side(q); return { x: q.x - 2 * s * n.x, y: q.y - 2 * s * n.y }; };
    // Where the back of the page is drawn: reflection across the fold of the
    // page's back (the back is the mirror image of the front: u = W - x).
    const a00 = 1 - 2 * n.x * n.x;
    const a01 = -2 * n.x * n.y;
    const a11 = 1 - 2 * n.y * n.y;
    const k = 2 * (m.x * n.x + m.y * n.y);
    const matrix = [-a00, -a01, a01, a11, W * a00 + k * n.x, W * a01 + k * n.y];
    return { n, m, d, lifted, flat, flap: lifted.map(reflect), matrix };
}

const path = (ctx, poly) => {
    ctx.beginPath();
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
};

/** A PDF of 2+ pages as a book. `onPage(text)` reports "Pages 2–3 of 5". */
function FlipBook({ pages, onPage, turnRef }) {
    const n = pages.length;
    const reduce = useReducedMotion();
    const stageRef = useRef(null);
    const canvasRef = useRef(null);
    const shadowRef = useRef(null);
    const [box, setBox] = useState(null);
    // The first page on screen (survives switching between book and single page).
    const [page, setPage] = useState(0);
    const pageRef = useRef(0);
    const turn = useRef(null);   // { lower, dir, top, P, anim, dragging }
    const drag = useRef(null);   // the one pointer turning a page
    const queued = useRef(0);    // a turn asked for while one is running
    const raf = useRef(0);
    const imgs = useRef(new Map());   // src → HTMLImageElement
    const bmps = useRef(new Map());   // src → { key, bmp } scaled to the page size
    const geo = useRef(null);

    useLayoutEffect(() => {
        const el = stageRef.current;
        if (!el) return undefined;
        const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    // ── Layout ──
    const aspect = pages[0].w / pages[0].h;
    const SW = box ? box.w : 0;
    const SH = box ? box.h : 0;
    const single = fit(SW, SH * 0.96, aspect);
    const half = fit(SW / 2, SH * 0.96, aspect);
    const spread = SW >= 640 && half.h >= single.h * 0.8;
    const { w: W, h: H } = spread ? half : single;
    const last = spread ? Math.floor(n / 2) : n - 1;
    const posOf = (p) => (spread ? Math.floor((p + 1) / 2) : p);
    const firstOf = (s) => (spread ? Math.max(0, 2 * s - 1) : s);
    const pos = posOf(page);

    // Page indexes (-1 = none). Spreads: 0 = page 1 alone on the right.
    const Li = (s) => (spread && s >= 1 && 2 * s - 1 < n ? 2 * s - 1 : -1);
    const Ri = (s) => (spread ? (2 * s < n ? 2 * s : -1) : (s >= 0 && s < n ? s : -1));
    const offsetOf = (s) => {
        if (!spread) return 0;
        if (Li(s) < 0) return -W / 2;
        if (Ri(s) < 0) return W / 2;
        return 0;
    };

    const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
    geo.current = {
        W, H, spread, last, dpr, SW, SH, Li, Ri, offsetOf,
        ox: spread ? SW / 2 : (SW - W) / 2,
        oy: (SH - H) / 2,
    };

    // ── Pictures: loaded once, then scaled to the page size (fast to draw every frame) ──
    const scheduleDraw = useCallback(() => {
        if (raf.current) return;
        raf.current = requestAnimationFrame(() => { raf.current = 0; drawRef.current(); });
    }, []);

    useEffect(() => {
        pages.forEach((p) => {
            if (imgs.current.has(p.src)) return;
            const im = new Image();
            im.decoding = 'async';
            im.src = p.src;
            // Decoded off the main thread before it is ever drawn, so a turn never
            // waits for a picture to decode mid-animation.
            const ready = () => { im.dataset.ready = '1'; scheduleDraw(); };
            if (im.decode) im.decode().then(ready, () => { if (im.complete && im.naturalWidth) ready(); });
            else im.onload = ready;
            imgs.current.set(p.src, im);
        });
    }, [pages, scheduleDraw]);

    useEffect(() => {
        if (!W || !H) return;
        let alive = true;
        pages.forEach((p) => {
            const f = fit(W, H, p.w / p.h);
            const tw = Math.round(f.w * dpr);
            const th = Math.round(f.h * dpr);
            const key = `${tw}x${th}`;
            const make = () => {
                const im = imgs.current.get(p.src);
                if (!alive || im?.dataset.ready !== '1' || bmps.current.get(p.src)?.key === key) return;
                if (typeof createImageBitmap !== 'function') return;
                createImageBitmap(im, { resizeWidth: tw, resizeHeight: th, resizeQuality: 'high' })
                    .then((bmp) => {
                        if (!alive) { bmp.close?.(); return; }
                        bmps.current.get(p.src)?.bmp.close?.();
                        bmps.current.set(p.src, { key, bmp });
                        scheduleDraw();
                    })
                    .catch(() => {});
            };
            const im = imgs.current.get(p.src);
            if (im?.dataset.ready === '1') make();
            else {
                const wait = window.setInterval(() => { if (!alive) window.clearInterval(wait); else if (im?.dataset.ready === '1') { window.clearInterval(wait); make(); } }, 60);
            }
        });
        return () => { alive = false; };
    }, [pages, W, H, dpr, scheduleDraw]);

    useEffect(() => () => {
        cancelAnimationFrame(raf.current);
        turn.current?.anim?.stop();
        bmps.current.forEach((b) => b.bmp.close?.());
    }, []);

    // ── Drawing ──
    const drawPage = (ctx, i, x, y, w, h) => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x, y, w, h);
        if (i < 0) return;
        const p = pages[i];
        const src = bmps.current.get(p.src)?.bmp || imgs.current.get(p.src);
        if (!src || (src instanceof HTMLImageElement && src.dataset.ready !== '1')) return;
        const f = fit(w, h, p.w / p.h);
        ctx.drawImage(src, x + (w - f.w) / 2, y + (h - f.h) / 2, f.w, f.h);
    };
    // The fold of an open book: the paper curves down into the spine.
    const spineShade = (ctx, side, g) => {
        if (!g.spread) return;
        const w = g.W * 0.09;
        const grad = side > 0 ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, -w, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0.20)');
        grad.addColorStop(0.35, 'rgba(0,0,0,0.07)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(side > 0 ? 0 : -w, 0, w, g.H);
    };

    const drawRef = useRef(() => {});
    drawRef.current = () => {
        const cv = canvasRef.current;
        const g = geo.current;
        if (!cv || !g || !g.W) return;
        const pw = Math.round(g.SW * g.dpr);
        const ph = Math.round(g.SH * g.dpr);
        if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
        const ctx = cv.getContext('2d');
        ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
        ctx.clearRect(0, 0, g.SW, g.SH);
        ctx.imageSmoothingQuality = 'high';

        const { W: w, H: h } = g;
        const t = turn.current;
        const s = t ? t.lower : posOf(pageRef.current);
        const C0 = t ? { x: w, y: t.top ? 0 : h } : null;
        const prog = t ? clamp((w - t.P.x) / (2 * w), 0, 1) : 0;
        const shift = t ? lerp(g.offsetOf(s), g.offsetOf(s + 1), easeInOut(prog)) : g.offsetOf(s);
        const ox = g.ox + shift;

        const leftI = g.spread ? g.Li(s) : -1;
        const frontI = g.Ri(s);
        const underI = t ? g.Ri(s + 1) : -1;
        // The back of the turning page is the next page — on an open book the
        // left page of the next spread, one page at a time simply the next page —
        // so a turn never shows a blank sheet.
        const backI = t ? (g.spread ? g.Li(s + 1) : g.Ri(s + 1)) : -1;

        // The book's shadow on the table (a plain element: cheap to move).
        const sh = shadowRef.current;
        if (sh) {
            const lx = leftI >= 0 || (t && prog > 0.5 && (backI >= 0 || !g.spread)) ? (g.spread ? -w : 0) : 0;
            const rx = (t ? underI >= 0 || prog < 0.5 : frontI >= 0) ? w : 0;
            sh.style.opacity = rx > lx ? '1' : '0';
            sh.style.transform = `translate(${ox + lx}px, ${g.oy}px)`;
            sh.style.width = `${Math.max(0, rx - lx)}px`;
            sh.style.height = `${h}px`;
        }

        ctx.translate(ox, g.oy);
        // Nothing is drawn outside the book: no corner poking out, no half-seen sheet.
        ctx.save();
        ctx.beginPath();
        ctx.rect(g.spread ? -w : 0, 0, g.spread ? 2 * w : w, h);
        ctx.clip();
        if (leftI >= 0) { drawPage(ctx, leftI, -w, 0, w, h); spineShade(ctx, -1, g); }

        const F = t ? foldOf(t.P, C0, w, h) : null;
        if (!F) {
            if (frontI >= 0) { drawPage(ctx, frontI, 0, 0, w, h); spineShade(ctx, 1, g); }
        } else {
            const lift = Math.sin(Math.PI * prog); // 0 flat … 1 standing up … 0 turned
            if (underI >= 0) {
                drawPage(ctx, underI, 0, 0, w, h);
                spineShade(ctx, 1, g);
                // The lifted page's shadow on the page it uncovers, deepest at the fold.
                if (F.lifted.length > 2) {
                    ctx.save();
                    path(ctx, F.lifted);
                    ctx.clip();
                    const len = Math.max(8, Math.min(F.d * 0.5, w * 0.45));
                    const gr = ctx.createLinearGradient(F.m.x, F.m.y, F.m.x + F.n.x * len, F.m.y + F.n.y * len);
                    gr.addColorStop(0, `rgba(0,0,0,${0.42 * (0.35 + 0.65 * lift)})`);
                    gr.addColorStop(0.3, `rgba(0,0,0,${0.16 * (0.35 + 0.65 * lift)})`);
                    gr.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.fillStyle = gr;
                    ctx.fillRect(-w, -h, 3 * w, 3 * h);
                    ctx.restore();
                }
            }
            // What is still flat of the turning page.
            if (frontI >= 0 && F.flat.length > 2) {
                ctx.save();
                path(ctx, F.flat);
                ctx.clip();
                drawPage(ctx, frontI, 0, 0, w, h);
                spineShade(ctx, 1, g);
                ctx.restore();
            }
            // The flap: the back of the page, folded over (always solid paper).
            if (F.flap.length > 2) {
                ctx.save();
                ctx.shadowColor = `rgba(0,0,0,${0.18 + 0.22 * lift})`;
                ctx.shadowBlur = 10 + 18 * lift;
                path(ctx, F.flap);
                ctx.fillStyle = '#fff';
                ctx.fill();
                ctx.restore();

                ctx.save();
                path(ctx, F.flap);
                ctx.clip();
                ctx.save();
                ctx.transform(...F.matrix);
                drawPage(ctx, backI, 0, 0, w, h);
                ctx.restore();
                // Light on the curve: a soft crease at the fold, a sheen, then the
                // paper shading off toward the free edge.
                const flapW = Math.max(6, F.d / 2);
                const gr = ctx.createLinearGradient(F.m.x, F.m.y, F.m.x - F.n.x * flapW, F.m.y - F.n.y * flapW);
                const k = 0.4 + 0.6 * lift;
                gr.addColorStop(0, `rgba(0,0,0,${0.16 * k})`);
                gr.addColorStop(0.05, `rgba(255,255,255,${0.06 * k})`);
                gr.addColorStop(0.2, `rgba(255,255,255,${0.12 * k})`);
                gr.addColorStop(0.5, 'rgba(255,255,255,0)');
                gr.addColorStop(1, `rgba(0,0,0,${0.12 * k})`);
                ctx.fillStyle = gr;
                ctx.fillRect(-2 * w, -h, 4 * w, 3 * h);
                ctx.restore();
            }
        }

        ctx.restore();

        // State for tests / assistive tech.
        const mode = g.spread ? 'spread' : 'single';
        if (cv.dataset.mode !== mode) cv.dataset.mode = mode;
        cv.dataset.turn = t ? prog.toFixed(3) : '';
    };

    // Redraw after layout / page changes.
    useLayoutEffect(() => { drawRef.current(); });

    // "Pages 2–3 of 5"
    useEffect(() => {
        if (!onPage || !W) return;
        if (spread) {
            const a = Li(pos) >= 0 ? 2 * pos : null;
            const b = Ri(pos) >= 0 ? 2 * pos + 1 : null;
            onPage(a && b ? `Pages ${a}–${b} of ${n}` : `Page ${a || b} of ${n}`);
        } else onPage(`Page ${pos + 1} of ${n}`);
    }, [pos, spread, n, W]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Turning ──
    const curveY = (x, top, liftK) => {
        const { W: w, H: h } = geo.current;
        const p = clamp((w - x) / (2 * w), 0, 1);
        const up = liftK * h * Math.sin(Math.PI * p);
        return top ? up : h - up;
    };

    const finish = (committed) => {
        const t = turn.current;
        if (!t) return;
        t.anim?.stop();
        let s;
        if (committed) s = t.dir > 0 ? t.lower + 1 : t.lower;
        else s = t.dir > 0 ? t.lower : t.lower + 1;
        turn.current = null;
        pageRef.current = firstOf(s);
        drawRef.current(); // the new flat pages, in the same frame — nothing jumps
        setPage(pageRef.current);
        const q = queued.current;
        queued.current = 0;
        if (q) requestAnimationFrame(() => turnTo(q)); // eslint-disable-line no-use-before-define
    };

    /** Animate the corner from where it is to flat (C0) or turned over (C1). */
    const settle = (toTurned, velocity = 0, auto = false) => {
        const t = turn.current;
        const { W: w } = geo.current;
        const committed = (t.dir > 0) === toTurned;
        t.toTurned = toTurned;
        if (reduce) { finish(committed); return; }
        const from = { ...t.P };
        const endX = toTurned ? -w : w;
        if (Math.abs(endX - from.x) < 0.5) { finish(committed); return; }
        const liftK = auto ? LIFT_AUTO : LIFT_DRAG;
        // Keep any height the finger gave the corner, fading out as it lands.
        const off = from.y - curveY(from.x, t.top, liftK);
        const opts = auto
            ? { duration: TURN_TIME * Math.max(0.4, Math.abs(endX - from.x) / (2 * w)), ease: TURN_EASE }
            : { ...SETTLE, velocity };
        t.anim = animate(from.x, endX, {
            ...opts,
            onUpdate: (x) => {
                if (turn.current !== t) return;
                const u = clamp((x - from.x) / (endX - from.x), 0, 1);
                const { W: ww, H: hh } = geo.current;
                t.P = reach({ x, y: curveY(x, t.top, liftK) + off * (1 - u) }, ww, hh, t.top);
                drawRef.current();
            },
            onComplete: () => { if (turn.current === t) finish(committed); },
        });
    };

    function turnTo(dir) {
        if (drag.current) return;
        if (turn.current) { if (!turn.current.dragging) queued.current = dir; return; }
        const s = posOf(pageRef.current);
        const g = geo.current;
        if (!g?.W) return;
        if (dir > 0 && s >= g.last) return;
        if (dir < 0 && s <= 0) return;
        const lower = dir > 0 ? s : s - 1;
        turn.current = { lower, dir, top: false, P: { x: dir > 0 ? g.W : -g.W, y: g.H } };
        settle(dir > 0, 0, true);
    }
    if (turnRef) turnRef.current = turnTo;

    // ── Drag / swipe / tap ──
    const local = (e) => {
        const r = stageRef.current.getBoundingClientRect();
        const g = geo.current;
        const t = turn.current;
        const s = t ? t.lower : posOf(pageRef.current);
        const prog = t ? clamp((g.W - t.P.x) / (2 * g.W), 0, 1) : 0;
        const shift = t ? lerp(g.offsetOf(s), g.offsetOf(s + 1), easeInOut(prog)) : g.offsetOf(s);
        return { x: e.clientX - r.left - g.ox - shift, y: e.clientY - r.top - g.oy };
    };
    const onBook = (q) => {
        const g = geo.current;
        const m = 24;
        return q.y >= -m && q.y <= g.H + m && q.x >= (g.spread ? -g.W : 0) - m && q.x <= g.W + m;
    };

    const onPointerDown = (e) => {
        if (drag.current || (e.button !== undefined && e.button > 0)) return; // one hand at a time
        const q = local(e);
        if (!onBook(q)) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const t = turn.current;
        const d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, q0: q, at: performance.now(), samples: [{ x: e.clientX, at: performance.now() }], started: false, ignored: false };
        if (t) {
            // Catch the page mid-turn and carry on from there.
            t.anim?.stop();
            t.anim = null;
            t.dragging = true;
            queued.current = 0;
            d.started = true;
            d.caught = true;
            d.P0 = { ...t.P };
        }
        drag.current = d;
    };

    const onPointerMove = (e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId || d.ignored) return;
        const now = performance.now();
        d.samples.push({ x: e.clientX, at: now });
        while (d.samples.length > 2 && now - d.samples[0].at > 90) d.samples.shift();
        let dx = e.clientX - d.x0;
        let dy = e.clientY - d.y0;
        const g = geo.current;
        if (!d.started) {
            if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
            if (Math.abs(dx) < Math.abs(dy)) { d.ignored = true; return; }
            const dir = dx < 0 ? 1 : -1;
            const s = posOf(pageRef.current);
            if ((dir > 0 && s >= g.last) || (dir < 0 && s <= 0)) { d.ignored = true; return; }
            const top = d.q0.y < g.H * 0.4;
            const start = { x: dir > 0 ? g.W : -g.W, y: top ? 0 : g.H };
            turn.current = { lower: dir > 0 ? s : s - 1, dir, top, P: start, dragging: true };
            d.started = true;
            d.P0 = start;
            d.x0 = e.clientX; // from here the corner follows the finger exactly
            d.y0 = e.clientY;
            dx = 0;
            dy = 0;
        }
        const t = turn.current;
        if (!t) return;
        const x = d.P0.x + dx;
        const y = curveY(x, t.top, LIFT_DRAG) + (d.P0.y - curveY(d.P0.x, t.top, LIFT_DRAG)) + dy;
        t.P = reach({ x, y }, g.W, g.H, t.top);
        scheduleDraw();
    };

    const release = (e, cancelled = false) => {
        const d = drag.current;
        if (!d || (e && d.id !== e.pointerId)) return;
        drag.current = null;
        const t = turn.current;
        if (!d.started) {
            const moved = e ? Math.hypot(e.clientX - d.x0, e.clientY - d.y0) : 99;
            if (!cancelled && !d.ignored && moved < 8 && performance.now() - d.at < 600) {
                const g = geo.current;
                const next = g.spread ? d.q0.x > 0 : d.q0.x > g.W * 0.35;
                turnTo(next ? 1 : -1);
            }
            return;
        }
        if (!t) return;
        t.dragging = false;
        // A tap on a page that is already turning: let it carry on (and take the
        // tap as one more turn), rather than dropping it where it was caught.
        if (d.caught && !cancelled && e && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) {
            const g0 = geo.current;
            const next = g0.spread ? d.q0.x > 0 : d.q0.x > g0.W * 0.35;
            queued.current = next ? 1 : -1;
            settle(t.toTurned ?? t.dir > 0, 0, true);
            return;
        }
        // The hand's speed over its last 100 ms (a finger that rested before
        // lifting has no speed, so the page goes wherever it is closer to).
        const now = performance.now();
        const recent = d.samples.filter((p) => now - p.at <= 100);
        if (e) recent.push({ x: e.clientX, at: now });
        const a = recent[0];
        const b = recent[recent.length - 1];
        const vx = recent.length > 1 && b.at - a.at > 8 ? (b.x - a.x) / (b.at - a.at) : 0; // px per ms
        const g = geo.current;
        const prog = clamp((g.W - t.P.x) / (2 * g.W), 0, 1);
        let toTurned;
        if (vx < -0.3) toTurned = true;
        else if (vx > 0.3) toTurned = false;
        else toTurned = prog > 0.5;
        settle(toTurned, vx * 1000);
    };

    // A resize mid-turn: land the page where it was heading.
    useEffect(() => {
        const t = turn.current;
        if (!t) return;
        drag.current = null;
        finish(clamp((geo.current.W - t.P.x) / (2 * geo.current.W), 0, 1) > 0.5 === (t.dir > 0));
    }, [W, H, spread]); // eslint-disable-line react-hooks/exhaustive-deps

    // Losing the window mid-drag (alt-tab, a call) never leaves a page hanging.
    useEffect(() => {
        const drop = () => { if (drag.current) release(null, true); };
        window.addEventListener('blur', drop);
        document.addEventListener('visibilitychange', drop);
        return () => { window.removeEventListener('blur', drop); document.removeEventListener('visibilitychange', drop); };
    }); // eslint-disable-line react-hooks/exhaustive-deps

    const labelNow = spread
        ? [Li(pos), Ri(pos)].filter((i) => i >= 0).map((i) => `page ${i + 1}`).join(' and ')
        : `page ${pos + 1}`;

    return (
        <div className="ngi-av-stage" ref={stageRef}>
            <span className="ngi-av-shadow" ref={shadowRef} aria-hidden="true" />
            <canvas
                ref={canvasRef}
                className="ngi-av-canvas"
                role="img"
                aria-roledescription="book"
                aria-label={`Showing ${labelNow} of ${n}. Drag a page corner, swipe, or use the arrow keys to turn pages.`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={(e) => release(e)}
                onPointerCancel={(e) => release(e, true)}
                onLostPointerCapture={(e) => release(e, true)}
                onContextMenu={(e) => e.preventDefault()}
            />
            <button type="button" className="ngi-av-arrow is-prev" onClick={() => turnTo(-1)} disabled={pos <= 0} aria-label="Previous page"><Icon name="prev" size={22} /></button>
            <button type="button" className="ngi-av-arrow is-next" onClick={() => turnTo(1)} disabled={pos >= last} aria-label="Next page"><Icon name="next" size={22} /></button>
        </div>
    );
}

/** A flyer, a photo or a one-page PDF: shown whole. */
function SinglePage({ page, name }) {
    const stageRef = useRef(null);
    const [box, setBox] = useState(null);
    useLayoutEffect(() => {
        const el = stageRef.current;
        if (!el) return undefined;
        const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    const size = box ? fit(box.w, box.h, page.w / page.h) : null;
    return (
        <div className="ngi-av-stage" ref={stageRef}>
            {size && (
                <motion.div
                    className="ngi-av-single"
                    style={{ width: size.w, height: size.h }}
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                    <img src={page.src} alt={name} draggable={false} />
                </motion.div>
            )}
        </div>
    );
}

/**
 * The viewer: `attachments` of one process, opened at `start`.
 */
export default function AttachmentViewer({ processName, attachments, start = 0, onClose }) {
    const [active, setActive] = useState(clamp(start, 0, attachments.length - 1));
    const [mounted, setMounted] = useState(false);
    const [counter, setCounter] = useState('');
    const [hint, setHint] = useState(true);
    const closeRef = useRef(null);
    const turnRef = useRef(null);
    const a = attachments[active];
    const many = a.pages.length > 1;

    useEffect(() => {
        setMounted(true);
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        const opener = document.activeElement;
        window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
        return () => {
            document.body.style.overflow = overflow;
            if (opener && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
        };
    }, []);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowRight') turnRef.current?.(1);
            else if (e.key === 'ArrowLeft') turnRef.current?.(-1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    // The "drag to turn" hint fades after a few seconds.
    useEffect(() => {
        setHint(true);
        const t = window.setTimeout(() => setHint(false), 4200);
        return () => window.clearTimeout(t);
    }, [active]);

    if (!mounted) return null;
    const download = a.kind === 'pdf' ? (a.file ? `${a.file.src}?download=1` : '') : a.pages[0].src;

    return createPortal(
        <motion.div
            className="ngi-av-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`${a.name} — ${processName}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <header className="ngi-av-head">
                <div className="ngi-av-title">
                    <span className="ngi-av-kicker">{processName}</span>
                    <strong>{a.name}</strong>
                    <span className="ngi-av-meta">{attachmentMeta(a)}</span>
                </div>
                <div className="ngi-av-actions">
                    {a.kind === 'pdf' && a.file && (
                        <a className="ngi-av-btn is-ghost" href={a.file.src} target="_blank" rel="noopener noreferrer" title="Open the PDF in a new tab">
                            <Icon name="open" size={18} /><span>Open PDF</span>
                        </a>
                    )}
                    {download && (
                        <a className="ngi-av-btn" href={download} download={a.kind === 'pdf' ? a.file?.name : `${a.name}.webp`}>
                            <Icon name="download" size={18} /><span>Download</span>
                        </a>
                    )}
                    <button type="button" className="ngi-av-close" onClick={onClose} ref={closeRef} aria-label="Close"><Icon name="close" /></button>
                </div>
            </header>

            {attachments.length > 1 && (
                <nav className="ngi-av-tabs" aria-label="Attachments">
                    {attachments.map((x, i) => (
                        <button key={x.id} type="button" className={i === active ? 'is-active' : ''} aria-current={i === active} onClick={() => setActive(i)}>
                            {x.name}
                        </button>
                    ))}
                </nav>
            )}

            <div className="ngi-av-body" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
                {many
                    ? <FlipBook key={a.id} pages={a.pages} onPage={setCounter} turnRef={turnRef} />
                    : <SinglePage key={a.id} page={a.pages[0]} name={a.name} />}
            </div>

            {many && (
                <footer className="ngi-av-foot">
                    <button type="button" className="ngi-av-step" onClick={() => turnRef.current?.(-1)} aria-label="Previous page"><Icon name="prev" size={18} /></button>
                    <span className="ngi-av-counter" aria-live="polite">{counter}</span>
                    <button type="button" className="ngi-av-step" onClick={() => turnRef.current?.(1)} aria-label="Next page"><Icon name="next" size={18} /></button>
                    <span className={`ngi-av-hint${hint ? ' is-on' : ''}`} aria-hidden="true">Drag or swipe a page to turn it</span>
                </footer>
            )}
        </motion.div>,
        document.body
    );
}
