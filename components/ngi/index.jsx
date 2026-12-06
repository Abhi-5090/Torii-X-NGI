'use client'
import React, { useState, useEffect } from 'react';
import NgiHeader from './ngi-header';
import WhoWeAre from './who-we-are';
import Programs from './programs';
import Courses from './courses';
import SelectionProcess from './selection-process';
import CollegesStrip from './colleges-strip';
import Events from './events';
import Team from './team';
import NgiFooter from './ngi-footer';
import RegistrationModal from './registration-modal';
import AnnouncementModal from './announcement-modal';
import WhatsAppCommunityModal from './whatsapp-community-modal';

// `catalog` — programmes, course cards and intake status from Admin →
// Programs & Courses, read on the server by app/page.jsx (lib/catalog-view.js
// toSiteCatalog has the shape).
// `site` — Admin → Website: `hidden` section keys, the `hero` (Who We Are) and
// the visible selection `processes` (lib/site-view.js toSiteContent). A hidden
// section is not rendered at all, and the header and footer drop its link, so
// nothing on the page points at a section that is not there.
const NgiMain = ({ catalog, site }) => {
    const hidden = new Set(site?.hidden || []);
    const shows = (key) => !hidden.has(key);
    const [isRegisterOpen, setIsRegisterOpen] = useState(false);
    // Which intake the form should open on. A program card passes its key; the
    // header / hero buttons pass nothing (or a click event) and get the default.
    const [registerProgram, setRegisterProgram] = useState(null);
    const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
    const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);
    // The live announcement now comes from the admin dashboard, not a hardcoded
    // file — null until it's fetched (or if nothing is currently published).
    const [announcement, setAnnouncement] = useState(null);

    // Always land on the hero on load/refresh. Two things are handled here:
    // 1) Disable the browser's scroll restoration so a refresh doesn't drop the
    //    user back to wherever they were (e.g. the footer/contact section).
    // 2) The Courses section renders full-height on the server and then collapses
    //    on mount, shifting lower sections up — resetting to top avoids the page
    //    settling on the wrong section after that shift.
    useEffect(() => {
        if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
            window.history.scrollRestoration = 'manual';
        }
        window.scrollTo(0, 0);
    }, []);

    // Fetch whatever announcement is currently live from the admin dashboard.
    // Auto-open it once per visitor per announcement id — dismissing one stores
    // its id, so refreshes/returns don't nag, but a *new* announcement (a new
    // id) always gets shown even if an older one was already dismissed.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch('/api/announcements/active', { cache: 'no-store' });
                const json = await res.json();
                if (cancelled || !json?.announcement) return;
                setAnnouncement(json.announcement);

                let seen = null;
                try { seen = window.localStorage.getItem('ngi_announcement_seen'); } catch { /* private mode */ }
                if (seen !== json.announcement.id) {
                    window.setTimeout(() => { if (!cancelled) setIsAnnouncementOpen(true); }, 600);
                }
            } catch { /* no announcement — fail silently, nothing to show */ }
        })();
        return () => { cancelled = true; };
    }, []);

    const handleOpenRegister = (programKey) => {
        setRegisterProgram(typeof programKey === 'string' ? programKey : null);
        setIsRegisterOpen(true);
    };
    const handleCloseRegister = () => setIsRegisterOpen(false);

    const handleOpenAnnouncement = () => setIsAnnouncementOpen(true);
    const handleCloseAnnouncement = () => {
        setIsAnnouncementOpen(false);
        try {
            if (announcement) window.localStorage.setItem('ngi_announcement_seen', announcement.id);
        } catch { /* private mode — it'll just re-open next visit */ }
    };

    const handleOpenWhatsApp = () => setIsWhatsAppOpen(true);
    const handleCloseWhatsApp = () => setIsWhatsAppOpen(false);

    // From the announcement pop-up: dismiss it first, then surface the community
    // chooser so the two modals never stack on top of each other.
    const handleJoinCommunityFromAnnouncement = () => {
        handleCloseAnnouncement();
        setIsWhatsAppOpen(true);
    };

    return (
        <div className="ngi-landing">
            <NgiHeader
                onOpenRegister={handleOpenRegister}
                onOpenAnnouncements={handleOpenAnnouncement}
                onOpenWhatsApp={handleOpenWhatsApp}
                announcementCount={announcement ? 1 : 0}
                hiddenSections={site?.hidden}
            />
            {shows('who-we-are') && <WhoWeAre hero={site?.hero} hiddenSections={site?.hidden} onOpenRegister={handleOpenRegister} />}
            {shows('colleges') && <CollegesStrip />}
            {shows('programs') && <Programs programs={catalog.programs} onOpenRegister={handleOpenRegister} />}
            {shows('courses') && (
                <Courses
                    cards={catalog.courseCards}
                    programs={catalog.programs}
                    coursesByKey={catalog.coursesByKey}
                    onOpenRegister={handleOpenRegister}
                />
            )}
            {shows('selection-process') && <SelectionProcess processes={site?.processes} />}
            {/* Every section has an entry in navItems
                (components/ngi/ngi-header.jsx) and navLinks
                (components/ngi/ngi-footer.jsx); both filter on
                hiddenSections. Removing a section from the code means removing
                its two nav entries in the same change. */}
            {shows('events') && <Events />}
            {shows('team') && <Team />}
            <div id="contact">
                <NgiFooter hiddenSections={site?.hidden} />
            </div>

            {/* Student Registration Modal Pop-up */}
            <RegistrationModal
                isOpen={isRegisterOpen}
                onClose={handleCloseRegister}
                initialProgramKey={registerProgram}
                intakes={catalog.intakes}
            />

            {/* Announcement Pop-up (auto-opens once; reopen via header bell) */}
            <AnnouncementModal
                isOpen={isAnnouncementOpen}
                onClose={handleCloseAnnouncement}
                onJoinCommunity={handleJoinCommunityFromAnnouncement}
                announcement={announcement}
            />

            {/* WhatsApp community chooser (Community + Year-wise Groups tabs) */}
            <WhatsAppCommunityModal
                isOpen={isWhatsAppOpen}
                onClose={handleCloseWhatsApp}
            />
        </div>
    );
};

export default NgiMain;
