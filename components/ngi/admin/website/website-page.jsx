'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAdmin } from '../admin-context';
import {
    IconAlert, IconLandmark, IconLayers, IconBook, IconFunnel, IconCalendar, IconUsers,
} from '../../dashboard/dashboard-icons';
import SectionsManager from './sections-manager';
import HeroManager from './hero-manager';
import ProcessesManager from './processes-manager';
import CatalogTab from './catalog-tab';
import EventsManager from '../events-manager';
import TeamManager from '../team-manager';

// Admin → Website: every part of the home page, in the order the page shows
// them. Sections comes first (switch any of the others off); then one tab per
// section. Events, Team and Programs & Courses were separate rail modules
// until 2026-12-01 — their old addresses redirect here (next.config.js).
//
// The tabs are icons; the name slides out of the icon on hover or keyboard
// focus, and stays out on the tab you are on, so you always know where you
// are (and so the tabs make sense on a phone, which has no hover). Sections
// has no icon and always shows its name. The tab is kept in the address
// (?tab=…) so a refresh or a shared link opens the same one.
export const WEBSITE_TABS = [
    { key: 'sections', label: 'Sections' },
    { key: 'hero', label: 'Who We Are', Icon: IconLandmark, section: 'who-we-are' },
    { key: 'programs', label: 'Programs We Offer', Icon: IconLayers, section: 'programs' },
    { key: 'courses', label: 'Courses We Offer', Icon: IconBook, section: 'courses' },
    { key: 'processes', label: 'Selection Process', Icon: IconFunnel, section: 'selection-process' },
    { key: 'events', label: 'Moments That Define Us', Icon: IconCalendar, section: 'events' },
    { key: 'team', label: 'Meet the Team', Icon: IconUsers, section: 'team' },
];
const TAB_KEYS = WEBSITE_TABS.map((t) => t.key);

// Tabs that edit what /api/admin/site returns. The others load their own data.
const SITE_TABS = new Set(['sections', 'hero', 'processes']);

export default function WebsitePage({ initialTab }) {
    const { unauthorized } = useAdmin();
    const [tab, setTab] = useState(TAB_KEYS.includes(initialTab) ? initialTab : 'sections');
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const tabRefs = useRef({});

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/site', { cache: 'no-store' });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json();
            if (!json.success) throw new Error(json.message || 'Could not load the website settings.');
            setData(json);
            setError('');
        } catch (e) {
            setError(e.message || 'Could not load the website settings. Please check your connection.');
        }
    }, [unauthorized]);

    useEffect(() => { load(); }, [load]);

    // On a phone the tab row scrolls sideways: bring the open tab into view.
    // Done on the row itself (not scrollIntoView), so the page never jumps
    // vertically. Runs after the tab has opened, so its full width counts.
    useEffect(() => {
        const el = tabRefs.current[tab];
        const row = el?.parentElement;
        if (!row || row.scrollWidth <= row.clientWidth) return undefined;
        const t = window.setTimeout(() => {
            const pad = 12;
            const left = el.offsetLeft - pad;
            const right = el.offsetLeft + el.offsetWidth + pad - row.clientWidth;
            if (row.scrollLeft > left) row.scrollTo({ left, behavior: 'smooth' });
            else if (row.scrollLeft < right) row.scrollTo({ left: right, behavior: 'smooth' });
        }, 450); // the label opens over 0.42s
        return () => window.clearTimeout(t);
    }, [tab]);

    const open = (key, { focus = false } = {}) => {
        setTab(key);
        // Keep the tab in the address without a navigation (no server round trip).
        try { window.history.replaceState(window.history.state, '', key === 'sections' ? '/admin/website' : `/admin/website?tab=${key}`); } catch { /* ignore */ }
        if (focus) tabRefs.current[key]?.focus({ preventScroll: true });
    };

    // Arrow keys move between tabs (WAI-ARIA tabs pattern), Home / End jump.
    const onTabKey = (e) => {
        const i = TAB_KEYS.indexOf(tab);
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TAB_KEYS.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        open(TAB_KEYS[(to + TAB_KEYS.length) % TAB_KEYS.length], { focus: true });
    };


    let body;
    if (SITE_TABS.has(tab) && error) {
        body = <div className="ann-form-banner error cat-load-error" role="status"><IconAlert /><span>{error}</span></div>;
    } else if (SITE_TABS.has(tab) && !data) {
        body = <div className="ann-mgr-panel is-page"><div className="ann-mgr-body"><div className="ann-history-empty">Loading the website settings…</div></div></div>;
    } else if (tab === 'sections') {
        body = <SectionsManager hidden={data.hidden} processes={data.processes} onChanged={load} onOpen={(key) => open(key)} tabs={WEBSITE_TABS} />;
    } else if (tab === 'hero') {
        body = <HeroManager hero={data.hero} hiddenSections={data.hidden} onChanged={load} />;
    } else if (tab === 'processes') {
        body = <ProcessesManager processes={data.processes} onChanged={load} />;
    } else if (tab === 'programs' || tab === 'courses') {
        body = <CatalogTab key={tab} kind={tab} />;
    } else if (tab === 'events') {
        body = <EventsManager />;
    } else {
        body = <TeamManager />;
    }

    return (
        <>
            <header className="cp-topbar">
                <div className="cp-topbar__brand">
                    <img className="cp-topbar__logo" src="/assets/images/ngi/project-images/torii-dark-text.svg" alt="ToriiMinds" width="500" height="240" />
                    <div className="cp-topbar__titles">
                        <h1 className="cp-topbar__title">Website</h1>
                        <p className="cp-topbar__sub">Every part of the home page, in the order it appears — edited here, live on the website on save</p>
                    </div>
                </div>
            </header>

            <div className="web-tabs" role="tablist" aria-label="Parts of the website" onKeyDown={onTabKey}>
                {WEBSITE_TABS.map((t) => {
                    const active = t.key === tab;
                    const off = t.section && data?.hidden?.includes(t.section);
                    return (
                        <button
                            key={t.key}
                            ref={(el) => { tabRefs.current[t.key] = el; }}
                            type="button"
                            role="tab"
                            id={`web-tab-${t.key}`}
                            aria-selected={active}
                            aria-controls="web-tabpanel"
                            aria-label={t.Icon ? t.label : undefined}
                            tabIndex={active ? 0 : -1}
                            className={`web-tab${active ? ' is-active' : ''}${t.Icon ? '' : ' is-text'}${off ? ' is-off' : ''}`}
                            onClick={() => open(t.key)}
                        >
                            {t.Icon && (
                                <span className="web-tab-icon" aria-hidden="true">
                                    <t.Icon />
                                    {/* A section switched off in Sections is marked on its tab. */}
                                    {off && <span className="web-tab-off" />}
                                </span>
                            )}
                            <span className="web-tab-label" aria-hidden={t.Icon ? 'true' : undefined}>
                                <span className="web-tab-label-clip">
                                    <span className="web-tab-label-text">{t.label}</span>
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>

            <div id="web-tabpanel" role="tabpanel" aria-labelledby={`web-tab-${tab}`}>
                {body}
            </div>
        </>
    );
}
