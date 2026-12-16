// Eligibility lists for selection processes: the Excel / CSV of candidates an
// admin drops in (Admin → Website → Selection Process → Registration form →
// "Eligible candidates only"). Only a USN on the list can register, and the
// candidate's row is stored with their registration.
//
// Server only (ExcelJS + MongoDB). The pure rules (normalizeUsn, limits) are in
// lib/process-form-schema.js.

import { Readable } from 'stream';
import ExcelJS from 'exceljs';
import { ObjectId } from 'mongodb';
import {
    getEligibilityListsCollection, getEligibilityRowsCollection, getSelectionProcessesCollection,
} from './mongodb';
import { normalizeUsn, ELIGIBILITY_LIMITS } from './process-form-schema';

const L = ELIGIBILITY_LIMITS;
const PREVIEW_ROWS = 6;
const UNUSED_LIST_TTL_MS = 24 * 60 * 60 * 1000;

// ── Reading the sheet ───────────────────────────────────────────────────────

const pad = (n) => String(n).padStart(2, '0');

/** One cell as text: dates as YYYY-MM-DD, formulas as their result, links as their text. */
function cellText(v) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) {
        if (Number.isNaN(v.getTime())) return '';
        return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    }
    if (typeof v === 'number') return Number.isFinite(v) ? String(Number(v.toPrecision(12))) : '';
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'object') {
        if (Array.isArray(v.richText)) return v.richText.map((r) => r.text || '').join('');
        if ('result' in v) return cellText(v.result);
        if ('text' in v) return cellText(v.text);
        if ('error' in v) return '';
        return '';
    }
    return String(v);
}

const tidy = (s, max) => String(s).replace(/\s+/g, ' ').trim().slice(0, max);

const colLetter = (n) => {
    let s = '';
    for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
    return s;
};

/**
 * Buffer of an .xlsx or .csv → { columns: ['USN', …], rows: [{ USN: '…' }, …] }.
 * The header row is the first row (of the first 15) with at least two filled
 * cells, so a title line above the table ("Eligible students — Infosys 2026")
 * is skipped. Empty rows are dropped. Throws Error(message) for the admin.
 */
export async function readSheet(buffer, fileName = '') {
    const workbook = new ExcelJS.Workbook();
    const isCsv = /\.csv$/i.test(fileName);
    try {
        if (isCsv) await workbook.csv.read(Readable.from(buffer));
        else await workbook.xlsx.load(buffer);
    } catch {
        throw new Error(/\.xls$/i.test(fileName)
            ? 'Old .xls files cannot be read. Open it in Excel and “Save As” .xlsx, then upload that.'
            : 'Could not read that file. Please upload an Excel (.xlsx) or CSV file.');
    }
    const sheet = workbook.worksheets.find((ws) => ws.actualRowCount > 0);
    if (!sheet) throw new Error('That file has no rows.');

    const rowValues = (row) => {
        const out = [];
        row.eachCell({ includeEmpty: true }, (cell, n) => {
            // A merged title ("Eligible students — Infosys") repeats its text in
            // every cell of the merge: keep it only in the first one.
            out[n] = cell.isMerged && cell.master && cell.master !== cell ? '' : tidy(cellText(cell.value), L.cell);
        });
        return out;
    };

    let headerRow = 0;
    let headerCells = [];
    for (let r = 1; r <= Math.min(15, sheet.rowCount); r += 1) {
        const cells = rowValues(sheet.getRow(r));
        if (new Set(cells.filter(Boolean)).size >= 2) { headerRow = r; headerCells = cells; break; }
    }
    if (!headerRow) throw new Error('Could not find the heading row. The first row should be the column names (USN, Name, Branch…).');

    // Column positions: every heading, plus unnamed columns that hold data.
    const raw = [];
    for (let r = headerRow + 1; r <= sheet.rowCount; r += 1) {
        const cells = rowValues(sheet.getRow(r));
        if (cells.some(Boolean)) raw.push(cells);
        if (raw.length > L.rows) throw new Error(`That list has more than ${L.rows.toLocaleString('en-IN')} rows. Please split it.`);
    }
    const width = Math.max(headerCells.length, ...raw.map((c) => c.length));
    const positions = [];
    for (let n = 1; n < width; n += 1) {
        if (headerCells[n] || raw.some((c) => c[n])) positions.push(n);
    }
    if (positions.length > L.columns) throw new Error(`That sheet has ${positions.length} columns; at most ${L.columns} are supported.`);

    const used = new Set();
    const columns = positions.map((n) => {
        let name = tidy(headerCells[n] || '', L.header) || `Column ${colLetter(n)}`;
        const base = name;
        for (let i = 2; used.has(name.toLowerCase()); i += 1) name = `${base} (${i})`;
        used.add(name.toLowerCase());
        return name;
    });

    const rows = raw.map((cells) => Object.fromEntries(columns.map((c, i) => [c, cells[positions[i]] || ''])));
    if (!rows.length) throw new Error('The sheet has headings but no candidates under them.');
    return { columns, rows };
}

// ── Guessing which column is which ──────────────────────────────────────────

const USN_RE = /\b(usn|roll|reg(istration)?\.?\s*(no|num|number|id)?|hall\s*ticket|ht\s*no|htno|admission\s*(no|number)|enrol(l)?ment|student\s*id|university\s*(no|number|seat))\b/i;
const NAME_RE = /\bname\b/i;
const NOT_STUDENT_NAME_RE = /\b(father|mother|parent|guardian|college|company|branch|dept|department|course|file|user)\b/i;
const BRANCH_RE = /\b(branch|dept|department|stream|specialisation|specialization|discipline|programme|program|course)\b/i;

/** { usnColumn, nameColumn, branchColumn } — the admin can change any of them. */
export function guessColumns(columns, rows) {
    const filled = (c) => rows.filter((r) => r[c]).length;
    const distinct = (c) => new Set(rows.map((r) => normalizeUsn(r[c])).filter(Boolean)).size;
    const usnCandidates = columns.filter((c) => USN_RE.test(c));
    // The best USN column is the one with the most distinct values.
    const usnColumn = usnCandidates.sort((a, b) => distinct(b) - distinct(a))[0] || '';
    const names = columns.filter((c) => NAME_RE.test(c) && !NOT_STUDENT_NAME_RE.test(c) && c !== usnColumn);
    const nameColumn = names.find((c) => /student|full|candidate/i.test(c)) || names[0] || '';
    const branchColumn = columns.filter((c) => BRANCH_RE.test(c) && c !== usnColumn && c !== nameColumn).sort((a, b) => filled(b) - filled(a))[0] || '';
    return { usnColumn, nameColumn, branchColumn };
}

/** How many rows have no USN, and which USNs appear more than once. */
function usnStats(rows, usnColumn) {
    if (!usnColumn) return { missingUsn: rows.length, duplicates: [], unique: 0 };
    const seen = new Map();
    let missingUsn = 0;
    for (const r of rows) {
        const u = normalizeUsn(r[usnColumn]);
        if (!u) { missingUsn += 1; continue; }
        seen.set(u, (seen.get(u) || 0) + 1);
    }
    const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([u]) => u);
    return { missingUsn, duplicates, unique: seen.size };
}

// ── Storing ─────────────────────────────────────────────────────────────────

const toId = (id) => (typeof id === 'string' && /^[a-f0-9]{24}$/.test(id) ? new ObjectId(id) : null);

/** What the admin builder shows about a list. */
export function listSummary(list) {
    if (!list) return null;
    return {
        listId: String(list._id),
        fileName: list.fileName,
        columns: list.columns,
        usnColumn: list.usnColumn,
        guess: list.guess || {},
        count: list.count,
        rows: list.rows,
        missingUsn: list.missingUsn,
        duplicates: list.duplicates,
        preview: list.preview,
        createdAt: list.createdAt,
        editedAt: list.editedAt || null,
    };
}

async function insertRows(listId, rows, usnColumn) {
    const collection = await getEligibilityRowsCollection();
    const docs = rows.map((data, i) => ({ listId, usn: usnColumn ? normalizeUsn(data[usnColumn]) : '', data, i }));
    for (let i = 0; i < docs.length; i += 2000) {
        await collection.insertMany(docs.slice(i, i + 2000), { ordered: false });
    }
}

async function createList({ fileName, columns, rows, usnColumn, guess, editedAt }) {
    const stats = usnStats(rows, usnColumn);
    const lists = await getEligibilityListsCollection();
    const _id = new ObjectId();
    // The list record goes in last, so a half-written upload is never offered.
    await insertRows(_id, rows, usnColumn);
    const list = {
        _id,
        fileName: tidy(fileName || 'eligibility-list.xlsx', 160),
        columns,
        usnColumn,
        guess,
        rows: rows.length,
        count: stats.unique,
        missingUsn: stats.missingUsn,
        duplicates: stats.duplicates.slice(0, 50),
        duplicateCount: stats.duplicates.length,
        preview: rows.slice(0, PREVIEW_ROWS),
        createdAt: new Date(),
        ...(editedAt ? { editedAt } : {}),
    };
    await lists.insertOne(list);
    return list;
}

/** A freshly uploaded file → a stored list (with the columns guessed). */
export async function storeUploadedList(buffer, fileName) {
    const { columns, rows } = await readSheet(buffer, fileName);
    const guess = guessColumns(columns, rows);
    const list = await createList({ fileName, columns, rows, usnColumn: guess.usnColumn, guess });
    sweepUnusedLists().catch(() => {});
    return list;
}

/**
 * The admin picked a different USN column. The list is copied with the new
 * key — never changed in place, so a process already live on the old list
 * keeps working exactly as published until "Save Changes".
 */
export async function rekeyList(listId, usnColumn) {
    const _id = toId(listId);
    if (!_id) return null;
    const lists = await getEligibilityListsCollection();
    const list = await lists.findOne({ _id });
    if (!list) return null;
    if (!list.columns.includes(usnColumn)) throw new Error('That column is not in the list.');
    if (list.usnColumn === usnColumn) return list;
    const rows = (await (await getEligibilityRowsCollection()).find({ listId: _id }, { projection: { data: 1 } }).sort({ i: 1 }).toArray()).map((r) => r.data);
    return createList({ fileName: list.fileName, columns: list.columns, rows, usnColumn, guess: list.guess, editedAt: list.editedAt });
}

// ── Editing in the admin (the "Edit" sheet) ─────────────────────────────────

/** One page of a list's rows as arrays in column order (the editor loads it page by page). */
export async function readListRows(listId, offset = 0, limit = 5000) {
    const list = await getList(listId);
    if (!list) return null;
    const docs = await (await getEligibilityRowsCollection())
        .find({ listId: list._id }, { projection: { _id: 0, data: 1 } })
        .sort({ i: 1 })
        .skip(Math.max(0, offset))
        .limit(Math.min(Math.max(1, limit), 5000))
        .toArray();
    return { list, rows: docs.map((d) => list.columns.map((c) => d.data?.[c] ?? '')) };
}

/** An error whose message is written for the admin. */
const editError = (message) => Object.assign(new Error(message), { forAdmin: true });

/**
 * Checks what the editor sends: { columns: ['USN', …], usnColumn, rows: [['1NC…', …], …] }.
 * Blank rows are dropped. Returns { columns, usnColumn, rows: [{ USN: … }] } or throws editError.
 */
export function cleanEditedSheet(input) {
    const rawCols = Array.isArray(input?.columns) ? input.columns : [];
    if (!rawCols.length) throw editError('The list needs at least one column.');
    if (rawCols.length > L.columns) throw editError(`At most ${L.columns} columns are supported.`);
    const columns = rawCols.map((c) => tidy(c ?? '', L.header));
    const seen = new Set();
    columns.forEach((c, i) => {
        if (!c) throw editError(`Column ${colLetter(i + 1)} needs a heading.`);
        if (seen.has(c.toLowerCase())) throw editError(`Two columns are called “${c}”. Please give each column its own heading.`);
        seen.add(c.toLowerCase());
    });
    const usnColumn = tidy(input?.usnColumn ?? '', L.header);
    // A stage's results sheet may have no USN column (a list of names is fine).
    const usnOptional = input?.usnOptional === true;
    if (!columns.includes(usnColumn) && !(usnOptional && !usnColumn)) throw editError('Choose which column holds the USN.');
    const rawRows = Array.isArray(input?.rows) ? input.rows : [];
    const rows = [];
    for (const r of rawRows) {
        const cells = columns.map((_, i) => tidy(cellText(Array.isArray(r) ? r[i] : ''), L.cell));
        if (!cells.some(Boolean)) continue;
        rows.push(Object.fromEntries(columns.map((c, i) => [c, cells[i]])));
        if (rows.length > L.rows) throw editError(`At most ${L.rows.toLocaleString('en-IN')} rows are supported.`);
    }
    if (!rows.length) throw editError('The list has no candidates. Add at least one row.');
    return { columns, usnColumn, rows };
}

/**
 * The admin edited the sheet. Like a new upload, the edit is stored as a NEW
 * list — a process already live on the old list keeps it until "Save Changes".
 */
export async function saveEditedList(listId, input) {
    const list = await getList(listId);
    if (!list) return null;
    const { columns, usnColumn, rows } = cleanEditedSheet(input);
    const created = await createList({ fileName: list.fileName, columns, rows, usnColumn, guess: guessColumns(columns, rows), editedAt: new Date() });
    sweepUnusedLists().catch(() => {});
    return created;
}

export async function getList(listId) {
    const _id = toId(listId);
    if (!_id) return null;
    return (await getEligibilityListsCollection()).findOne({ _id });
}

/** Every candidate of a list, in the sheet's order: [{ usn, data }]. */
export async function listRows(listId) {
    const _id = toId(listId);
    if (!_id) return [];
    return (await getEligibilityRowsCollection())
        .find({ listId: _id }, { projection: { _id: 0, usn: 1, data: 1 } })
        .sort({ i: 1 })
        .toArray();
}

/** The candidate with this USN on the list, or null. */
export async function findCandidate(listId, rawUsn) {
    const _id = toId(listId);
    const usn = normalizeUsn(rawUsn);
    if (!_id || !usn) return null;
    return (await getEligibilityRowsCollection()).findOne({ listId: _id, usn }, { sort: { i: 1 } });
}

/**
 * Before a process is published: the list it points at must still exist, and
 * the file name, count, columns and USN column are taken from the stored list
 * — never from the browser. Returns { registration } or { errors }.
 */
export async function resolveEligibility(registration) {
    if (registration?.access !== 'eligibility' || !registration.eligibility) return { registration };
    const e = registration.eligibility;
    const list = await getList(e.listId);
    if (!list) return { errors: { 'registration.eligibility': 'This eligibility list has expired. Please upload the Excel again.' } };
    const has = (c) => (c && list.columns.includes(c) ? c : '');
    return {
        registration: {
            ...registration,
            eligibility: {
                listId: String(list._id),
                fileName: list.fileName,
                count: list.count,
                columns: list.columns,
                usnColumn: list.usnColumn,
                nameColumn: has(e.nameColumn),
                branchColumn: has(e.branchColumn),
                showColumns: (e.showColumns || []).filter((c) => list.columns.includes(c)),
            },
        },
    };
}

// ── A stage's results (the shortlist announced after a round) ───────────────

/**
 * The columns shown on the website when the admin has not picked any: the
 * USN, name and branch if they can be found, else the first three columns.
 */
export function defaultResultColumns(list) {
    const g = list.guess || {};
    const picked = [list.usnColumn || g.usnColumn, g.nameColumn, g.branchColumn].filter((c) => c && list.columns.includes(c));
    return picked.length ? [...new Set(picked)] : list.columns.slice(0, 3);
}

/**
 * Before a process is published: every stage's results list must still exist;
 * its file name, count and columns come from the stored list, never from the
 * browser. Returns { steps } or { errors } keyed 'steps.2.results'.
 */
export async function resolveResults(steps = []) {
    const errors = {};
    const out = await Promise.all(steps.map(async (s, i) => {
        if (!s.results) return s;
        const list = await getList(s.results.listId);
        if (!list) { errors[`steps.${i}.results`] = 'This results sheet has expired. Please upload the Excel again.'; return s; }
        const show = (s.results.show || []).filter((c) => list.columns.includes(c));
        return {
            ...s,
            results: {
                listId: String(list._id),
                fileName: list.fileName,
                count: list.rows,
                columns: list.columns,
                usnColumn: list.usnColumn || '',
                show: show.length ? show : defaultResultColumns(list),
                ...(s.results.note ? { note: s.results.note } : {}),
                // When this version of the sheet was uploaded or last edited.
                announcedAt: list.editedAt || list.createdAt,
            },
        };
    }));
    return Object.keys(errors).length ? { errors } : { steps: out };
}

/** The shortlist as the website shows it: only the chosen columns, in sheet order. */
export async function readResults(results) {
    const list = await getList(results?.listId);
    if (!list) return null;
    const show = (results.show || []).filter((c) => list.columns.includes(c));
    const columns = show.length ? show : defaultResultColumns(list);
    const docs = await (await getEligibilityRowsCollection())
        .find({ listId: list._id }, { projection: { _id: 0, data: 1 } })
        .sort({ i: 1 })
        .toArray();
    return { columns, rows: docs.map((d) => columns.map((c) => d.data?.[c] ?? '')) };
}

/** Lists no process (published or draft) uses, older than a day, are deleted with their rows. */
export async function sweepUnusedLists() {
    const lists = await getEligibilityListsCollection();
    const old = await lists.find({ createdAt: { $lt: new Date(Date.now() - UNUSED_LIST_TTL_MS) } }, { projection: { _id: 1 } }).toArray();
    if (!old.length) return 0;
    const processes = await getSelectionProcessesCollection();
    const usedDocs = await processes.find(
        {
            $or: [
                { 'registration.eligibility.listId': { $exists: true } },
                { 'draft.form.registration.eligibility.listId': { $exists: true } },
                { 'steps.results.listId': { $exists: true } },
                { 'draft.form.steps.results.listId': { $exists: true } },
            ],
        },
        { projection: { 'registration.eligibility.listId': 1, 'draft.form.registration.eligibility.listId': 1, 'steps.results.listId': 1, 'draft.form.steps.results.listId': 1 } }
    ).toArray();
    const stepLists = (steps) => (Array.isArray(steps) ? steps.map((s) => s?.results?.listId) : []);
    const used = new Set(usedDocs.flatMap((p) => [
        p.registration?.eligibility?.listId, p.draft?.form?.registration?.eligibility?.listId,
        ...stepLists(p.steps), ...stepLists(p.draft?.form?.steps),
    ]).filter(Boolean).map(String));
    const gone = old.map((l) => l._id).filter((id) => !used.has(String(id)));
    if (!gone.length) return 0;
    await (await getEligibilityRowsCollection()).deleteMany({ listId: { $in: gone } });
    await lists.deleteMany({ _id: { $in: gone } });
    return gone.length;
}
