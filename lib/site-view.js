// Built-in content and site shapes for Admin → Website. PURE (no database) —
// the same split as lib/catalog-view.js: lib/site-store.js reads MongoDB and
// hands the records to these functions; when the database cannot be read the
// site renders the built-in content instead of an empty page.

import { BUILTIN_HERO } from '../components/ngi/who-we-are-data';
import { SELECTION_STEPS } from '../components/ngi/selection-process-data';
import { toSiteProcess, SITE_SECTION_KEYS } from './site-schema';
import { NO_REGISTRATION } from './process-form-schema';

/** The processes the site ships with — copied into the database once (switched off on NGI). */
export function builtInProcesses() {
    return [{
        key: 'ai-ready-engineers',
        name: 'AI Ready Engineers',
        subtitle: '3rd Year',
        attachments: [],
        intro: 'Eight stages from the orientation to the final list — three of them narrow the field. Here is exactly what each one asks of you.',
        // NGI: a starting TEMPLATE, switched off. Its stages, dates and rounds
        // come from the VVITU × ToriiMinds selection; edit them in Admin →
        // Website → Selection Process before switching it on. While no process
        // is on, the section and its header/footer links stay off the site.
        visible: false,
        order: 0,
        // `step` and `tier` are derived (toSiteProcess), so they are not stored.
        steps: SELECTION_STEPS.map(({ step, tier, ...s }) => s),
        // No cover and no registration form: add both before switching it on.
        cover: null,
        registration: { ...NO_REGISTRATION },
    }];
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/** Database processes plus any built-in not copied in yet (and not deleted). */
export function mergeProcesses(fromDb = [], seeded = []) {
    const owned = new Set([...seeded, ...fromDb.map((p) => p.key)]);
    return [...fromDb, ...builtInProcesses().filter((p) => !owned.has(p.key))].sort(byOrder);
}

/** A hero record with every field present (older or partial records fill from the built-in). */
export function heroWithDefaults(hero) {
    if (!hero) return BUILTIN_HERO;
    return {
        lead: hero.lead || BUILTIN_HERO.lead,
        phrases: hero.phrases?.length ? hero.phrases : BUILTIN_HERO.phrases,
        paragraph: hero.paragraph || BUILTIN_HERO.paragraph,
        ctas: Array.isArray(hero.ctas) ? hero.ctas : BUILTIN_HERO.ctas,
        stats: Array.isArray(hero.stats) ? hero.stats : BUILTIN_HERO.stats,
        slides: hero.slides?.length ? hero.slides : BUILTIN_HERO.slides,
    };
}

/**
 * Everything the landing page needs from Admin → Website:
 *   hidden     section keys switched off (the selection process is also
 *              hidden whenever no process is switched on)
 *   hero       the Who We Are content, slides already filtered to visible
 *   processes  visible selection processes, in order, in the site shape
 */
export function toSiteContent({ hidden = [], hero = null, processes = [] } = {}) {
    const h = heroWithDefaults(hero);
    // `unpublished`: created with "Save as Draft" and never published.
    const shown = processes.filter((p) => p.visible !== false && !p.unpublished).map((p) => toSiteProcess(p));
    const off = new Set(hidden.filter((k) => SITE_SECTION_KEYS.includes(k)));
    if (!shown.length) off.add('selection-process');
    return {
        hidden: [...off],
        hero: { ...h, slides: h.slides.filter((s) => s.visible !== false).map(({ key, title, caption, image }) => ({ key, title, caption, image: image.src })) },
        processes: shown,
    };
}

export const builtInSiteContent = () => toSiteContent({ processes: builtInProcesses() });
