// The course syllabus as an Excel workbook — download it (blank, or filled
// with a course's current syllabus), edit it in Excel, import it back into the
// course form. SERVER ONLY (exceljs).
//
// Sheets, matched by name (case-insensitive), columns matched by header name:
//
//   Course    Field | Value — Title, Level, Prerequisites, Overview,
//             Card Title, Card Category, Card Description
//   Lists     Outcomes | Card Highlights | Card Keywords (one per row)
//   Roadmap   Step | Title | Caption | Tags | Logo Fit | Final Milestone
//             (logos are picked in the form — a sheet can't carry them)
//   Modules   Module No | Module Name | Tag (optional) | Topic — one row per
//             topic (see parseModuleRows in lib/catalog-schema.js)

import ExcelJS from 'exceljs';
import { MODULE_SHEET_COLUMNS, parseModuleRows, modulesToRows, clean } from './catalog-schema';

// Hex because ExcelJS wants ARGB, not CSS vars — same values as the theme tokens
// --ngi-primary and --ngi-bg-coral-tint.
const HEADER_FILL = 'FFE2544C';
const NOTE_FILL = 'FFFFF3EF';

const COURSE_FIELDS = [
    ['Title', (c) => c.title],
    ['Level', (c) => c.level],
    ['Prerequisites', (c) => c.prerequisites],
    ['Overview', (c) => c.overview],
    ['Card Title', (c) => c.card?.title],
    ['Card Category', (c) => c.card?.categoryLabel],
    ['Card Description', (c) => c.card?.description],
];

function styleHeader(row) {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } }; });
}

/** A workbook for `course` (or a blank one when null). Returns a Buffer. */
export async function courseWorkbook(course) {
    const c = course || { outcomes: [], journey: [], modules: [], card: {} };
    const wb = new ExcelJS.Workbook();
    wb.creator = 'NGI × ToriiMinds admin';

    const help = wb.addWorksheet('How to use');
    help.columns = [{ width: 110 }];
    [
        'Course syllabus template — Admin → Programs & Courses → Courses → Edit / Add → "Import from Excel".',
        '',
        'Fill in the sheets, save, and import the file into the course form. Nothing is published until you press Save in the form.',
        'Only sheets that are present are imported, so you can delete a sheet you don’t want to change.',
        '',
        'Course — one row per field (Field | Value). Card Title is optional: leave it empty to use the course Title on the card.',
        'Lists — Outcomes, Card Highlights and Card Keywords, one per row, each in its own column.',
        'Roadmap — the "Path to Placement-Ready" milestones, top to bottom. Tags: separate with ;  Logo Fit: "Fit" shows the whole logo, "Fill" crops to fill.',
        '          Final Milestone: "Yes" for the destination (usually the last one). Logos are chosen in the form after importing.',
        'Modules — one row per topic. Write the Module No and Module Name on the module’s first row; leave them empty on the rows below',
        '          for the same module (or repeat them — both work). Module numbers and topic counts on the website are worked out automatically.',
        '          Example:   1 | Arrays & Matrices | | Array Basics & Traversal',
        '                       |                   | | Array Manipulation',
        '                     2 | Strings           | | String Basics',
    ].forEach((line) => help.addRow([line]));
    help.getRow(1).font = { bold: true, size: 13 };

    const info = wb.addWorksheet('Course');
    info.columns = [{ header: 'Field', width: 22 }, { header: 'Value', width: 110 }];
    styleHeader(info.getRow(1));
    COURSE_FIELDS.forEach(([label, get]) => {
        const row = info.addRow([label, get(c) || '']);
        row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
        row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NOTE_FILL } };
    });

    const lists = wb.addWorksheet('Lists');
    lists.columns = [{ header: 'Outcomes', width: 70 }, { header: 'Card Highlights', width: 55 }, { header: 'Card Keywords', width: 30 }];
    styleHeader(lists.getRow(1));
    const outcomes = c.outcomes || [];
    const highlights = c.card?.highlights || [];
    const tags = c.card?.tags || [];
    for (let i = 0; i < Math.max(outcomes.length, highlights.length, tags.length); i++) {
        lists.addRow([outcomes[i] || '', highlights[i] || '', tags[i] || '']);
    }

    const road = wb.addWorksheet('Roadmap');
    road.columns = [
        { header: 'Step', width: 7 }, { header: 'Title', width: 34 }, { header: 'Caption', width: 30 },
        { header: 'Tags', width: 70 }, { header: 'Logo Fit', width: 10 }, { header: 'Final Milestone', width: 15 },
    ];
    styleHeader(road.getRow(1));
    (c.journey || []).forEach((n, i) => road.addRow([
        i + 1, n.label, n.caption || '', (n.tags || []).join('; '), n.fit === 'contain' ? 'Fit' : 'Fill', n.destination ? 'Yes' : 'No',
    ]));

    const mods = wb.addWorksheet('Modules');
    mods.columns = MODULE_SHEET_COLUMNS.map((header, i) => ({ header, width: [11, 46, 15, 70][i] }));
    styleHeader(mods.getRow(1));
    modulesToRows(c.modules || []).forEach((r) => mods.addRow(r));
    mods.views = [{ state: 'frozen', ySplit: 1 }];

    return Buffer.from(await wb.xlsx.writeBuffer());
}

/** ExcelJS cell value -> plain text (rich text, formulas, links, numbers). */
function cellText(v) {
    if (v == null) return '';
    if (typeof v === 'object') {
        if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
        if ('result' in v) return cellText(v.result);
        if ('text' in v) return cellText(v.text);
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        return '';
    }
    return String(v);
}

function sheetRows(ws) {
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
        const values = [];
        row.eachCell({ includeEmpty: true }, (cell, col) => { values[col - 1] = cellText(cell.value); });
        rows.push(Array.from(values, (x) => x ?? ''));
    });
    return rows;
}

const norm = (h) => clean(h).toLowerCase().replace(/[^a-z]/g, '');
const findSheet = (wb, name) => wb.worksheets.find((ws) => norm(ws.name) === norm(name));
const yes = (v) => /^(y|yes|true|1)$/i.test(clean(v));

/**
 * Read a filled-in template. Returns { course, sheets, warnings } where
 * `course` holds only what the file contained (so the form overwrites only
 * those fields), or { error }.
 */
export async function readCourseWorkbook(buffer) {
    const wb = new ExcelJS.Workbook();
    try {
        await wb.xlsx.load(buffer);
    } catch {
        return { error: 'That file could not be read. Please upload the .xlsx template (File → Save As → Excel Workbook).' };
    }
    const course = {};
    const card = {};
    const sheets = [];
    const warnings = [];

    const info = findSheet(wb, 'Course');
    if (info) {
        sheets.push('Course');
        const map = new Map(sheetRows(info).map((r) => [norm(r[0]), clean(r[1])]));
        const take = (label, assign) => { if (map.has(norm(label))) assign(map.get(norm(label))); };
        take('Title', (v) => { course.title = v; });
        take('Level', (v) => { course.level = v; });
        take('Prerequisites', (v) => { course.prerequisites = v; });
        take('Overview', (v) => { course.overview = v; });
        take('Card Title', (v) => { card.title = v; });
        take('Card Category', (v) => { card.categoryLabel = v; });
        take('Card Description', (v) => { card.description = v; });
    }

    const lists = findSheet(wb, 'Lists');
    if (lists) {
        sheets.push('Lists');
        const rows = sheetRows(lists);
        const head = (rows[0] || []).map(norm);
        const column = (name) => {
            const i = head.indexOf(norm(name));
            return i < 0 ? null : rows.slice(1).map((r) => clean(r[i])).filter(Boolean);
        };
        const o = column('Outcomes'); if (o) course.outcomes = o;
        const h = column('Card Highlights'); if (h) card.highlights = h;
        const k = column('Card Keywords'); if (k) card.tags = k;
        if (!o && !h && !k) warnings.push('Lists: no Outcomes / Card Highlights / Card Keywords column found.');
    }

    const road = findSheet(wb, 'Roadmap');
    if (road) {
        sheets.push('Roadmap');
        const rows = sheetRows(road);
        const head = (rows[0] || []).map(norm);
        const col = (name) => head.indexOf(norm(name));
        const [t, cap, tg, fit, fin] = ['Title', 'Caption', 'Tags', 'Logo Fit', 'Final Milestone'].map(col);
        if (t < 0) {
            warnings.push('Roadmap: no Title column found — sheet skipped.');
        } else {
            course.journey = rows.slice(1).filter((r) => clean(r[t])).map((r) => ({
                label: clean(r[t]),
                caption: cap >= 0 ? clean(r[cap]) : '',
                tags: tg >= 0 ? clean(r[tg]).split(/[;\n]/).map(clean).filter(Boolean) : [],
                fit: fit >= 0 && /fit|contain|whole/i.test(clean(r[fit])) ? 'contain' : 'cover',
                destination: fin >= 0 && yes(r[fin]),
            }));
        }
    }

    const mods = findSheet(wb, 'Modules');
    if (mods) {
        sheets.push('Modules');
        const { modules, warnings: w } = parseModuleRows(sheetRows(mods));
        course.modules = modules;
        warnings.push(...w.map((x) => `Modules: ${x}`));
    }

    if (Object.keys(card).length) course.card = card;
    if (!sheets.length) return { error: 'No Course, Lists, Roadmap or Modules sheet found. Please use the downloaded template.' };
    return { course, sheets, warnings };
}
