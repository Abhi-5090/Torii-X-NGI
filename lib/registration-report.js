// "Eligible vs registered" for one selection process. PURE — the admin's
// Registrations table and the Excel download both build their rows here, so
// the numbers on screen and in the file are always the same.

import { normalizeUsn } from './process-form-schema';

export const STATUS = { registered: 'Registered', not: 'Not registered', extra: 'Registered · not on list' };

const BRANCH_LABEL_RE = /\b(branch|department|dept|stream|specialisation|specialization)\b/i;

/** The question an open form uses for the branch (id 'branch', or a label like "Department"). */
export function branchFieldOf(fields = []) {
    return fields.find((f) => f.id === 'branch') || fields.find((f) => BRANCH_LABEL_RE.test(f.label || '')) || null;
}

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const NO_BRANCH = '—';

/**
 * data = the registrations API's JSON. Returns:
 *   records:  one per candidate (eligibility) or registration (open), in sheet order —
 *             { key, status, usn, name, branch, data (sheet row), reg (registration | null) }
 *   branches: [{ name, eligible, registered (on the list), extra (registered, not on the list) }] by name
 *   totals:   { eligible, registered, not, extra, rate }
 */
export function buildReport(data) {
    if (!data) return { records: [], branches: [], totals: { eligible: 0, registered: 0, not: 0, extra: 0, rate: 0 } };
    const regs = data.rows || [];

    if (data.mode !== 'eligibility') {
        const bf = data.branchFieldId;
        const records = regs.map((r) => ({
            key: r.id,
            status: 'registered',
            usn: '',
            name: clean(r.answers?.['full-name']),
            branch: clean(bf ? r.answers?.[bf] : '') || NO_BRANCH,
            data: {},
            reg: r,
        }));
        const by = new Map();
        records.forEach((x) => by.set(x.branch, (by.get(x.branch) || 0) + 1));
        const branches = [...by.entries()].map(([name, n]) => ({ name, eligible: 0, registered: n, extra: 0 })).sort((a, b) => a.name.localeCompare(b.name));
        return { records, branches, totals: { eligible: 0, registered: regs.length, not: 0, extra: 0, rate: 0 } };
    }

    const e = data.eligibility || {};
    const regByUsn = new Map();
    for (const r of regs) if (r.usn && !regByUsn.has(r.usn)) regByUsn.set(r.usn, r);

    const seen = new Set();
    const records = [];
    for (const c of data.candidates || []) {
        const usn = c.usn || normalizeUsn(c.data?.[e.usnColumn]);
        if (!usn || seen.has(usn)) continue; // a repeated row in the sheet counts once
        seen.add(usn);
        const reg = regByUsn.get(usn) || null;
        records.push({
            key: usn,
            status: reg ? 'registered' : 'not',
            usn: clean(c.data?.[e.usnColumn]) || usn,
            name: clean(e.nameColumn ? c.data?.[e.nameColumn] : ''),
            branch: clean(e.branchColumn ? c.data?.[e.branchColumn] : '') || NO_BRANCH,
            data: c.data || {},
            reg,
        });
    }
    // Registered against an earlier list, and not on the one in use now.
    for (const r of regs) {
        if (!r.usn || seen.has(r.usn)) continue;
        seen.add(r.usn);
        records.push({
            key: `x-${r.usn}`,
            status: 'extra',
            usn: clean(r.candidate?.[e.usnColumn]) || r.usn,
            name: clean(r.name),
            branch: clean(r.branch) || NO_BRANCH,
            data: r.candidate || {},
            reg: r,
        });
    }

    const by = new Map();
    for (const x of records) {
        const b = by.get(x.branch) || { name: x.branch, eligible: 0, registered: 0, extra: 0 };
        if (x.status !== 'extra') b.eligible += 1;
        if (x.status === 'registered') b.registered += 1;
        if (x.status === 'extra') b.extra += 1;
        by.set(x.branch, b);
    }
    const eligible = records.filter((x) => x.status !== 'extra').length;
    const registered = records.filter((x) => x.status === 'registered').length;
    return {
        records,
        branches: [...by.values()].sort((a, b) => a.name.localeCompare(b.name)),
        totals: {
            eligible,
            registered,
            not: eligible - registered,
            extra: records.filter((x) => x.status === 'extra').length,
            rate: eligible ? Math.round((registered / eligible) * 1000) / 10 : 0,
        },
    };
}

/** Numbers sort as numbers ("9.1" before "10"), everything else as text, blanks last. */
export function compareValues(a, b) {
    const x = clean(a);
    const y = clean(b);
    if (!x && !y) return 0;
    if (!x) return 1;
    if (!y) return -1;
    const nx = Number(x);
    const ny = Number(y);
    if (Number.isFinite(nx) && Number.isFinite(ny) && /^-?[\d.]+$/.test(x) && /^-?[\d.]+$/.test(y)) return nx - ny;
    return x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' });
}
