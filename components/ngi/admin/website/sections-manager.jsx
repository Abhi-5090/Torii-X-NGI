'use client';

import { useState } from 'react';
import { SITE_SECTIONS } from '../../../../lib/site-schema';
import { useAdmin } from '../admin-context';
import { IconCheckCircle, IconAlert, IconEye, IconEyeOff, IconGlobe } from '../../dashboard/dashboard-icons';

// Admin → Website → Sections: one switch per landing-page section. Off removes
// the section from the page and its links from the header and footer, so the
// site never points at something that isn't there. Saved on every flip.
export default function SectionsManager({ hidden, processes, onChanged, onOpen, tabs = [] }) {
    // Section key → the Website tab that edits it (for the “Edit” buttons).
    const tabFor = Object.fromEntries(tabs.filter((t) => t.section).map((t) => [t.section, t]));
    const { unauthorized } = useAdmin();
    const [off, setOff] = useState(() => new Set(hidden));
    const [busy, setBusy] = useState(null);
    const [banner, setBanner] = useState(null);
    const liveProcesses = processes.filter((p) => p.visible && !p.unpublished).length;

    const flip = async (key) => {
        const next = new Set(off);
        if (next.has(key)) next.delete(key); else next.add(key);
        setBusy(key); setBanner(null); setOff(next);
        try {
            const res = await fetch('/api/admin/site/sections', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hidden: [...next] }) });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not save.');
            const label = SITE_SECTIONS.find((s) => s.key === key).label;
            setBanner({ type: 'success', text: next.has(key) ? `“${label}” is hidden from the website, with its menu links.` : `“${label}” is back on the website.` });
            await onChanged();
        } catch (e) {
            setOff(off); // put the switch back
            setBanner({ type: 'error', text: e.message || 'Network error. Please try again.' });
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className="ann-mgr-panel is-page evm cat">
            <div className="ann-mgr-head">
                <div className="ann-mgr-head-title">
                    <span className="ann-mgr-head-icon"><IconGlobe /></span>
                    <div>
                        <h3>Sections</h3>
                        <p>Hide any part of the home page. A hidden section disappears together with its header and footer links; switch it back on and it returns exactly as it was.</p>
                    </div>
                </div>
            </div>
            <div className="ann-mgr-body">
                {banner && (
                    <div className={`ann-form-banner ${banner.type}`} role="status">
                        {banner.type === 'success' ? <IconCheckCircle /> : <IconAlert />}
                        <span>{banner.text}</span>
                    </div>
                )}
                <div className="web-sections">
                    {SITE_SECTIONS.map((s, i) => {
                        const isOff = off.has(s.key);
                        // The selection process also hides itself when no process is on.
                        const autoOff = s.key === 'selection-process' && !isOff && liveProcesses === 0;
                        return (
                            <div key={s.key} className={`web-section ${isOff || autoOff ? 'is-off' : ''}`}>
                                <span className="web-section-num">{String(i + 1).padStart(2, '0')}</span>
                                <div className="web-section-text">
                                    <strong>{s.label}</strong>
                                    <span>{s.hint}</span>
                                    {autoOff && <span className="web-section-warn">Not shown right now — no selection process is switched on (Selection Process tab).</span>}
                                </div>
                                <span className={isOff || autoOff ? 'evm-card-hidden' : 'ann-history-live'}>
                                    {isOff ? <><IconEyeOff /> Hidden</> : autoOff ? <><IconEyeOff /> Not shown</> : <><IconCheckCircle /> Shown</>}
                                </span>
                                {onOpen && tabFor[s.key] && (() => {
                                    const T = tabFor[s.key];
                                    return (
                                        <button type="button" className="dash-btn web-section-edit" onClick={() => onOpen(T.key)} title={`Edit ${s.label}`}>
                                            <T.Icon /> Edit
                                        </button>
                                    );
                                })()}
                                <button type="button" className="dash-btn" disabled={busy !== null} onClick={() => flip(s.key)}>
                                    {busy === s.key ? 'Saving…' : isOff ? <><IconEye /> Show</> : <><IconEyeOff /> Hide</>}
                                </button>
                            </div>
                        );
                    })}
                </div>
                <p className="cat-help web-sections-foot">The header, footer and Contact block always stay. The page keeps this order: sections are hidden, not rearranged.</p>
            </div>
        </div>
    );
}
