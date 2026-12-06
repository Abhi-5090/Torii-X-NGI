// Line icons for the selection-process stages. Shared by the site
// (selection-process.jsx) and the stage editor in Admin → Website, so a stage
// can only ever be given an icon the site knows how to draw. The keys must
// match STEP_ICON_KEYS in lib/site-schema.js.

const ico = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round' };

export const SELECTION_ICONS = {
    campus: { label: 'Campus', svg: (<svg {...ico}><path d="M3 21h18M5 21V9l7-5 7 5v12" /><path d="M9.5 21v-5h5v5" /><path d="M9.5 12h.01M14.5 12h.01" /></svg>) },
    form: { label: 'Form', svg: (<svg {...ico}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></svg>) },
    monitor: { label: 'Online', svg: (<svg {...ico}><rect x="2.5" y="4" width="19" height="13" rx="2" /><path d="M8 21h8M12 17v4" /><path d="m10.5 8.5 3.5 2-3.5 2v-4Z" /></svg>) },
    code: { label: 'Coding', svg: (<svg {...ico}><path d="m9 17-5-5 5-5M15 7l5 5-5 5" /><path d="m13 4-2 16" /></svg>) },
    shield: { label: 'Proctored', svg: (<svg {...ico}><path d="M12 3 5 6v5.5c0 4.3 2.9 8.2 7 9.5 4.1-1.3 7-5.2 7-9.5V6l-7-3Z" /><path d="m9.3 12 1.9 1.9 3.5-3.6" /></svg>) },
    mic: { label: 'Communication', svg: (<svg {...ico}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" /><path d="M12 18v3M9 21h6" /></svg>) },
    chat: { label: 'Interview', svg: (<svg {...ico}><path d="M20 15a2.5 2.5 0 0 1-2.5 2.5H8L4 21V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5Z" /><path d="M9 9h6M9 12.5h4" /></svg>) },
    trophy: { label: 'Result', svg: (<svg {...ico}><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11" /><path d="M12 14v3M9 21h6l-1-4h-4l-1 4Z" /></svg>) },
    calendar: { label: 'Schedule', svg: (<svg {...ico}><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" /></svg>) },
    users: { label: 'Group', svg: (<svg {...ico}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></svg>) },
    clipboard: { label: 'Checklist', svg: (<svg {...ico}><rect x="5" y="4.5" width="14" height="17" rx="2" /><path d="M9 4.5V3.5h6v1" /><path d="m8.5 12 1.7 1.7 3.3-3.4M8.5 17.5h7" /></svg>) },
    star: { label: 'Highlight', svg: (<svg {...ico}><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" /></svg>) },
};

export const SELECTION_ICON_KEYS = Object.keys(SELECTION_ICONS);

export function SelectionIcon({ icon }) {
    return (SELECTION_ICONS[icon] || SELECTION_ICONS.form).svg;
}
