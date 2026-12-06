import React from 'react';

// Line icons for the programme & course catalogue. An admin picks one of these
// (or uploads a logo instead) for a course card or a programme's syllabus
// header — the value stored is { type: 'builtin', key } or { type: 'image', src }.
//
// These are the exact icons the site used when they were hard-coded in
// courses.jsx (course cards, drawn at 28px / stroke 2.2) and
// program-detail-modal.jsx (programme headers, 27px / stroke 1.85), so the
// cards and headers render identically now that they come from the database.
// Size and stroke belong to where an icon is drawn, not to the icon.

export const CATALOG_ICONS = {
    graph: {
        label: 'Graph',
        body: (<><circle cx="12" cy="5" r="3" /><circle cx="5" cy="19" r="3" /><circle cx="19" cy="19" r="3" /><line x1="12" y1="8" x2="5" y2="16" /><line x1="12" y1="8" x2="19" y2="16" /></>),
    },
    layers: {
        label: 'Layers',
        body: (<><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>),
    },
    robot: {
        label: 'Robot',
        body: (<><rect x="4" y="7" width="16" height="12" rx="2.5" /><path d="M12 7V4M9 3h6" /><circle cx="9" cy="13" r="1.2" /><circle cx="15" cy="13" r="1.2" /><path d="M1.5 11v4M22.5 11v4" /></>),
    },
    code: {
        label: 'Code',
        body: (<><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /><line x1="14" y1="4" x2="10" y2="20" /></>),
    },
    phone: {
        label: 'Mobile',
        body: (<><rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><line x1="12" y1="18" x2="12.01" y2="18" /></>),
    },
    gear: {
        label: 'Gear',
        body: (<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></>),
    },
    chart: {
        label: 'Chart',
        body: (<><path d="M3 3v18h18" /><path d="M7 15l3.5-4 3 3L20 7" /><circle cx="7" cy="15" r="1.2" /><circle cx="20" cy="7" r="1.2" /></>),
    },
    cloud: {
        label: 'Cloud',
        body: (<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />),
    },
    cpu: {
        label: 'Processor',
        body: (<><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /><line x1="9" y1="1" x2="9" y2="4" /><line x1="15" y1="1" x2="15" y2="4" /><line x1="9" y1="20" x2="9" y2="23" /><line x1="15" y1="20" x2="15" y2="23" /><line x1="20" y1="9" x2="23" y2="9" /><line x1="20" y1="14" x2="23" y2="14" /><line x1="1" y1="9" x2="4" y2="9" /><line x1="1" y1="14" x2="4" y2="14" /></>),
    },
    moon: {
        label: 'Moon',
        body: (<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />),
    },
    // NGI course cards.
    cup: {
        label: 'Java cup',
        body: (<><path d="M17 8h1a3 3 0 0 1 0 6h-1" /><path d="M3 8h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z" /><line x1="7" y1="2" x2="7" y2="5" /><line x1="11" y1="2" x2="11" y2="5" /></>),
    },
    briefcase: {
        label: 'Briefcase',
        body: (<><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" /><line x1="2" y1="13" x2="22" y2="13" /></>),
    },
    sparkles: {
        label: 'Sparkles',
        body: (<><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>),
    },
    trophy: {
        label: 'Trophy',
        body: (<><path d="M8 21h8" /><line x1="12" y1="17" x2="12" y2="21" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></>),
    },
    // Programme header icons.
    terminal: {
        label: 'Terminal',
        body: (<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m6 9 3 3-3 3" /><path d="M13 15h4" /></>),
    },
    brackets: {
        label: 'Brackets',
        body: (<><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></>),
    },
    chip: {
        label: 'Chip',
        body: (<><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" /></>),
    },
    braces: {
        label: 'Braces',
        body: (<><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1" /><path d="M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1" /></>),
    },
    binary: {
        label: 'Binary',
        body: (<><rect x="14" y="14" width="4" height="6" rx="1" /><rect x="6" y="4" width="4" height="6" rx="1" /><path d="M6 20h4M14 10h4M6 14h2v6M14 4h2v6" /></>),
    },
};

export const CATALOG_ICON_KEYS = Object.keys(CATALOG_ICONS);

/**
 * Draw a catalogue icon. `icon` is { type: 'builtin', key } or
 * { type: 'image', src }. A built-in icon is a stroked SVG in currentColor;
 * an uploaded logo is an <img> of the same box size.
 */
export function CatalogIcon({ icon, size = 28, strokeWidth = 2.2, alt = '' }) {
    if (icon?.type === 'image' && icon.src) {
        return <img className="ngi-catalog-icon-img" src={icon.src} alt={alt} width={size} height={size} />;
    }
    const def = CATALOG_ICONS[icon?.key] || CATALOG_ICONS.code;
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden={alt ? undefined : 'true'}>
            {def.body}
        </svg>
    );
}
