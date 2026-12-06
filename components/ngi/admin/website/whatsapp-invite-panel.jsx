'use client';

import { FORM_LIMITS, WHATSAPP_KINDS, whatsappKindOf, whatsappDefaultNote, parseWhatsAppLink } from '../../../../lib/process-form-schema';
import { Toggle, fieldError } from '../catalog/catalog-fields';
import WhatsAppGlyph from '../../whatsapp-glyph';

// Admin → Website → Selection Process → Registration form → "WhatsApp invite".
// The admin pastes the group / community / channel invite link; the student
// sees a Join button on the "You are registered!" screen — and only there: the
// link is sent by the register API after a registration is saved, never in
// the public process data (see app/api/selection/register/route.js).

const L = FORM_LIMITS;

/** Stored invite (or none) → the panel's state. */
export const toFormWhatsapp = (w) => ({
    on: Boolean(w?.link),
    link: w?.link || '',
    kind: whatsappKindOf(w?.kind).value,
    note: w?.note || '',
});

/** The panel's state → what the API validates (null when switched off). */
export const toPayloadWhatsapp = (w) => (w?.on ? { link: w.link, kind: w.kind, note: w.note } : null);

export default function WhatsAppInvitePanel({ value: w, onChange, errors, eligibility = false }) {
    const set = (patch) => onChange({ ...w, ...patch });
    const err = (name) => fieldError(errors, `registration.whatsapp.${name}`);
    const parsed = parseWhatsAppLink(w.link);
    const kind = whatsappKindOf(w.kind);
    const looksOk = Boolean(parsed.url) && !parsed.error;

    // A channel link can only be a channel; an invite link is a group or community.
    const setLink = (link) => {
        const p = parseWhatsAppLink(link);
        const patch = { link };
        if (p.url && p.channel && w.kind !== 'channel') patch.kind = 'channel';
        if (p.url && !p.channel && w.kind === 'channel') patch.kind = 'group';
        set(patch);
    };
    const tidyLink = () => { if (parsed.url && parsed.url !== w.link) set({ link: parsed.url }); };

    return (
        <div className={`web-wa${w.on ? ' is-on' : ''}`} id="wr-wa">
            <div className="web-wa-top">
                <span className="web-wa-logo"><WhatsAppGlyph size={22} /></span>
                <Toggle
                    id="wr-wa-on"
                    checked={w.on}
                    onChange={(on) => set({ on })}
                    label="Show a WhatsApp invite after registering"
                    hint={eligibility
                        ? 'Only eligible candidates who complete the registration see the Join button — the link is never shown on the website before that.'
                        : 'Only students who complete the registration see the Join button — the link is never shown on the website before that.'}
                />
            </div>

            {w.on && (
                <div className="web-wa-body">
                    <div className="web-wa-fields">
                        <div className="ann-field">
                            <label>It is a WhatsApp…</label>
                            <div className="web-seg web-wa-kind" role="radiogroup" aria-label="WhatsApp invite type">
                                {WHATSAPP_KINDS.map((k) => {
                                    // The type follows the link once one is pasted.
                                    const locked = looksOk && (parsed.channel ? k.value !== 'channel' : k.value === 'channel');
                                    return (
                                        <button key={k.value} type="button" role="radio" aria-checked={w.kind === k.value} disabled={locked} className={w.kind === k.value ? 'is-active' : ''} onClick={() => set({ kind: k.value })}>
                                            {k.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="ann-field">
                            <label htmlFor="wr-wa-link">Invite link <span className="req">*</span></label>
                            <div className="web-wa-link">
                                <input
                                    id="wr-wa-link"
                                    type="url"
                                    inputMode="url"
                                    autoComplete="off"
                                    spellCheck={false}
                                    placeholder={kind.value === 'channel' ? 'https://whatsapp.com/channel/…' : 'https://chat.whatsapp.com/…'}
                                    value={w.link}
                                    onChange={(e) => setLink(e.target.value)}
                                    onBlur={tidyLink}
                                    aria-invalid={Boolean(errors?.['registration.whatsapp.link'] || parsed.error)}
                                />
                                {looksOk && (
                                    <a className="dash-btn web-wa-test" href={parsed.url} target="_blank" rel="noopener noreferrer" title="Open the link to check it is the right one">
                                        Test link ↗
                                    </a>
                                )}
                            </div>
                            {parsed.error && w.link.trim()
                                ? <span className="ann-error">{parsed.error}</span>
                                : err('link') || (
                                    <span className="cat-help">
                                        {looksOk
                                            ? <span className="web-wa-ok">✓ WhatsApp {parsed.channel ? 'channel' : 'invite'} link</span>
                                            : kind.value === 'channel'
                                                ? 'In WhatsApp: open the channel → ⋮ → Channel info → Share → Copy link.'
                                                : kind.value === 'community'
                                                    ? 'In WhatsApp: open the community → Community info → Invite members → Copy link.'
                                                    : 'In WhatsApp: open the group → Group info → Invite via link → Copy link.'}
                                    </span>
                                )}
                        </div>

                        <div className="ann-field">
                            <label htmlFor="wr-wa-note">Message above the button <span className="ann-optional">(optional)</span><span className="evm-count">{w.note.length}/{L.whatsappNote.max}</span></label>
                            <textarea id="wr-wa-note" rows={2} maxLength={L.whatsappNote.max} placeholder={whatsappDefaultNote(kind.value)} value={w.note} onChange={(e) => set({ note: e.target.value })} />
                            {err('note') || <span className="cat-help">Leave empty to use the text shown in grey.</span>}
                        </div>
                    </div>

                    {/* What the student sees on the "You are registered!" screen. */}
                    <div className="web-wa-preview" aria-label="Preview">
                        <span className="web-wa-preview-tag">Student sees, after registering</span>
                        <div className="web-wa-card">
                            <p className="web-wa-card-title">One last step</p>
                            <p className="web-wa-card-text">{w.note.trim() || whatsappDefaultNote(kind.value)}</p>
                            <span className="web-wa-card-btn"><WhatsAppGlyph size={18} />{kind.join}<b aria-hidden="true">→</b></span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
