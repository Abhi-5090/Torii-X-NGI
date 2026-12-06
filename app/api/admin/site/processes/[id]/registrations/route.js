import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { isAuthenticated } from '../../../../../../../lib/dashboard-auth';
import { getSelectionProcessesCollection, getProcessRegistrationsCollection } from '../../../../../../../lib/mongodb';
import { toObjectId } from '../../../../../../../lib/catalog-store';
import { listRows } from '../../../../../../../lib/eligibility-store';
import { answerText } from '../../../../../../../lib/process-form-schema';
import { buildReport, branchFieldOf, STATUS } from '../../../../../../../lib/registration-report';
import { json, unauthorized } from '../../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_ROWS = 20000;

// Brand palette in ARGB for ExcelJS (same as the programme export).
const CORAL = 'FFE2544C';
const HEADER_TEXT = 'FFFFFFFF';
const STRIPE = 'FFFFF3EF';
const GREEN_BG = 'FFDCFCE7';
const GREEN_TEXT = 'FF166534';
const RED_BG = 'FFFEE2E2';
const RED_TEXT = 'FF991B1B';
const AMBER_BG = 'FFFEF3C7';
const AMBER_TEXT = 'FF92400E';

/** 'YYYY-MM-DD HH:mm' in IST. */
const formatIST = (date) => (date ? new Date(new Date(date).getTime() + 330 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ') : '');

/**
 * The form's questions as they stand, then any answer a student sent under a
 * question that has since been removed (so nothing they sent is lost).
 */
function questionColumns(fields, rows) {
    const cols = fields.map((f) => ({ id: f.id, label: f.label, type: f.type, removed: false }));
    const known = new Set(cols.map((c) => c.id));
    for (const r of rows) {
        for (const id of Object.keys(r.answers || {})) {
            if (!known.has(id)) { known.add(id); cols.push({ id, label: `${id} (removed question)`, type: 'text', removed: true }); }
        }
    }
    return cols;
}

/** Everything the admin's Registrations screen needs (and the Excel is built from). */
async function load(processId) {
    const _id = toObjectId(processId);
    if (!_id) return null;
    const process = await (await getSelectionProcessesCollection()).findOne({ _id }, { projection: { name: 1, key: 1, registration: 1 } });
    if (!process) return null;
    const reg = process.registration || {};
    const rows = await (await getProcessRegistrationsCollection())
        .find({ processId }, { projection: { uniqueKeys: 0 } })
        .sort({ createdAt: -1 })
        .limit(MAX_ROWS)
        .toArray();
    const eligibility = reg.access === 'eligibility' && reg.eligibility?.listId ? reg.eligibility : null;
    const candidates = eligibility ? await listRows(eligibility.listId) : [];
    const fields = reg.fields || [];
    return {
        success: true,
        process: { id: processId, name: process.name, key: process.key },
        mode: eligibility ? 'eligibility' : 'open',
        eligibility: eligibility ? {
            fileName: eligibility.fileName,
            columns: eligibility.columns || [],
            usnColumn: eligibility.usnColumn,
            nameColumn: eligibility.nameColumn || '',
            branchColumn: eligibility.branchColumn || '',
        } : null,
        candidates,
        branchFieldId: eligibility ? null : branchFieldOf(fields)?.id || null,
        questions: questionColumns(fields, rows),
        rows: rows.map((r) => ({
            id: String(r._id),
            registrationId: r.registrationId,
            usn: r.usn || '',
            name: r.name || '',
            branch: r.branch || '',
            candidate: r.candidate || null,
            answers: r.answers || {},
            createdAt: r.createdAt,
        })),
        truncated: rows.length === MAX_ROWS,
    };
}

/**
 * GET → JSON. ?format=xlsx downloads an Excel:
 *   &view=comparison  every eligible candidate with a Status column (Registered / Not registered)
 *   &view=registered  only the students who registered (default for an open form)
 *   &branch=<name>    only that branch;  &status=registered|not  only that status (comparison)
 */
export async function GET(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    let data;
    try {
        data = await load(params.id);
    } catch (error) {
        console.error('[admin/site/processes/:id/registrations] read failed:', error);
        return json({ success: false, message: 'Could not read the registrations.' }, 503);
    }
    if (!data) return json({ success: false, message: 'That process no longer exists.' }, 404);

    const q = request.nextUrl.searchParams;
    if (q.get('format') !== 'xlsx') return json(data);

    const eligibilityMode = data.mode === 'eligibility';
    const view = eligibilityMode && q.get('view') === 'comparison' ? 'comparison' : 'registered';
    const branch = q.get('branch') || '';
    const status = ['registered', 'not'].includes(q.get('status')) ? q.get('status') : '';

    const report = buildReport(data);
    let records = report.records;
    if (view === 'registered') records = records.filter((x) => x.status !== 'not');
    if (branch) records = records.filter((x) => x.branch === branch);
    if (status) records = records.filter((x) => (status === 'not' ? x.status === 'not' : x.status !== 'not'));
    // Registered list: newest first, as on screen. Comparison: the sheet's order.
    if (view === 'registered') records = [...records].sort((a, b) => new Date(b.reg.createdAt) - new Date(a.reg.createdAt));

    const origin = request.nextUrl.origin;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ToriiMinds × NGI';
    workbook.created = new Date();

    const styleHeader = (sheet, count) => {
        const header = sheet.getRow(1);
        header.font = { bold: true, color: { argb: HEADER_TEXT } };
        header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CORAL } };
        header.alignment = { vertical: 'middle' };
        header.height = 22;
        sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: count } };
    };

    // ── The main sheet ──
    const sheetCols = eligibilityMode ? data.eligibility.columns.filter((c) => c !== data.eligibility.usnColumn) : [];
    const usnLabel = eligibilityMode ? data.eligibility.usnColumn || 'USN' : '';
    const cols = [
        ...(view === 'comparison' ? [{ header: 'Status', key: '__status', width: 22 }] : []),
        ...(eligibilityMode ? [{ header: usnLabel, key: '__usn', width: 16 }] : []),
        ...sheetCols.map((c, i) => ({ header: c, key: `s${i}`, width: Math.min(40, Math.max(12, c.length + 4)) })),
        { header: 'Registration ID', key: '__id', width: 16 },
        ...data.questions.map((c, i) => ({ header: c.label, key: `q${i}`, width: Math.min(44, Math.max(14, c.label.length + 4)) })),
        { header: 'Registered At (IST)', key: '__at', width: 20 },
    ];
    const title = view === 'comparison' ? 'Eligible vs Registered' : 'Registered Students';
    const sheet = workbook.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1, xSplit: eligibilityMode ? (view === 'comparison' ? 2 : 1) : 0 }] });
    sheet.columns = cols;
    records.forEach((x, n) => {
        const row = { __status: STATUS[x.status], __usn: x.usn, __id: x.reg?.registrationId || '', __at: formatIST(x.reg?.createdAt) };
        sheetCols.forEach((c, i) => { row[`s${i}`] = x.data?.[c] ?? ''; });
        data.questions.forEach((c, i) => {
            const v = x.reg?.answers?.[c.id];
            // An uploaded file: its name, linked to the file (opens for a signed-in admin).
            row[`q${i}`] = v?.fileId
                ? { text: v.name || 'file', hyperlink: `${origin}/api/admin/site/processes/${data.process.id}/files/${v.fileId}` }
                : x.reg ? answerText(c, v) : '';
        });
        const added = sheet.addRow(row);
        if (n % 2 === 1) added.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STRIPE } };
        data.questions.forEach((c, i) => {
            const cell = added.getCell(`q${i}`);
            if (cell.value && typeof cell.value === 'object' && cell.value.hyperlink) cell.font = { color: { argb: 'FF2563EB' }, underline: true };
        });
        if (view === 'comparison') {
            const [bg, fg] = x.status === 'registered' ? [GREEN_BG, GREEN_TEXT] : x.status === 'not' ? [RED_BG, RED_TEXT] : [AMBER_BG, AMBER_TEXT];
            const cell = added.getCell('__status');
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
            cell.font = { bold: true, color: { argb: fg } };
        }
    });
    styleHeader(sheet, cols.length);

    // ── Summary: totals and branch by branch ──
    const summary = workbook.addWorksheet('Summary');
    summary.columns = eligibilityMode
        ? [{ header: 'Branch', key: 'b', width: 34 }, { header: 'Eligible', key: 'e', width: 12 }, { header: 'Registered', key: 'r', width: 12 }, { header: 'Not registered', key: 'n', width: 15 }, { header: 'Registered %', key: 'p', width: 14 }]
        : [{ header: 'Branch', key: 'b', width: 34 }, { header: 'Registered', key: 'r', width: 12 }];
    const branches = branch ? report.branches.filter((b) => b.name === branch) : report.branches;
    const pct = (r, e) => (e ? Math.round((r / e) * 1000) / 10 : '');
    branches.forEach((b) => summary.addRow(eligibilityMode
        ? { b: b.name, e: b.eligible, r: b.registered, n: b.eligible - b.registered, p: pct(b.registered, b.eligible) }
        : { b: b.name, r: b.registered }));
    const t = branches.reduce((acc, b) => ({ e: acc.e + b.eligible, r: acc.r + b.registered, x: acc.x + b.extra }), { e: 0, r: 0, x: 0 });
    const totalRow = summary.addRow(eligibilityMode
        ? { b: 'Total', e: t.e, r: t.r, n: t.e - t.r, p: pct(t.r, t.e) }
        : { b: 'Total', r: t.r });
    totalRow.font = { bold: true };
    styleHeader(summary, summary.columns.length);
    summary.addRow([]);
    summary.addRow([`${data.process.name} — ${title}${branch ? ` · ${branch}` : ''}${status ? ` · ${status === 'not' ? 'Not registered' : 'Registered'}` : ''}`]);
    if (eligibilityMode) summary.addRow([`Eligibility list: ${data.eligibility.fileName || ''}`]);
    if (eligibilityMode && t.x) summary.addRow([`${t.x} registered on an earlier list and are not on this one (Status “${STATUS.extra}”).`]);
    summary.addRow([`Downloaded ${formatIST(new Date())} IST`]);

    const buffer = await workbook.xlsx.writeBuffer();
    const stamp = formatIST(new Date()).slice(0, 10);
    const slug = (data.process.key || 'process').replace(/[^a-z0-9-]/gi, '');
    const tag = `${view === 'comparison' ? 'eligible-vs-registered' : 'registered'}${branch ? `-${branch.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}` : ''}${status ? `-${status === 'not' ? 'not-registered' : 'registered-only'}` : ''}`;
    return new NextResponse(buffer, {
        status: 200,
        headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="${slug}-${tag}-${stamp}.xlsx"`,
            'Cache-Control': 'no-store',
        },
    });
}
