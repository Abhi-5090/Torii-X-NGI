'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeUsn, ELIGIBILITY_LIMITS } from '../../../../lib/process-form-schema';
import { useAdmin } from '../admin-context';
import { IconPlus, IconX } from '../catalog/catalog-fields';
import { IconAlert } from '../../dashboard/dashboard-icons';

// Admin → Website → Selection Process → Registration form → eligibility list →
// "Edit": the uploaded sheet as an editable grid. Change any cell, rename /
// add / remove columns, add or delete candidates, paste straight from Excel.
// "Apply changes" stores the edited sheet as an updated list (the process
// uses it once the admin clicks "Save Changes" — until then a live process
// keeps the list it was published with). Rows are drawn only where they are
// on screen, so a list of thousands stays quick.

const L = ELIGIBILITY_LIMITS;
const RH = 40; // px — one row
const OVERSCAN = 8;
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
let seq = 0;
const nextKey = () => `k${(seq += 1)}`;

const isBlank = (row, cols) => cols.every((c) => !String(row.v[c.id] ?? '').trim());

async function gzipBody(text) {
    if (typeof CompressionStream !== 'function') return { body: text, headers: { 'Content-Type': 'application/json' } };
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const blob = await new Response(stream).blob();
    return { body: blob, headers: { 'Content-Type': 'application/octet-stream', 'x-body-gzip': '1' } };
}

// Also edits a stage's results sheet (stage-results-field.jsx): `results`
// changes the wording ("shortlisted") and lets the sheet have no USN column.
export default function EligibilitySheetEditor({ listId, fileName, onApply, onClose, results = false }) {
    const { unauthorized } = useAdmin();
    const [mounted, setMounted] = useState(false);
    const [cols, setCols] = useState(null);   // [{ id, name, orig }]
    const [rows, setRows] = useState([]);     // [{ k, v: { [colId]: text } }]
    const [usnId, setUsnId] = useState('');
    const [progress, setProgress] = useState({ done: 0, total: 0 });
    const [problem, setProblem] = useState('');
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [query, setQuery] = useState('');
    // Rows (by key) pinned when "Show only these" was turned on, so a row stays
    // in view while it is being fixed. null = filter off.
    const [onlyIssues, setOnlyIssues] = useState(null);
    const [view, setView] = useState({ top: 0, height: 600 });
    const scrollRef = useRef(null);
    const pendingFocus = useRef(null);

    // ── Load the whole sheet, page by page ──
    useEffect(() => {
        setMounted(true);
        let live = true;
        (async () => {
            try {
                let offset = 0;
                let total = Infinity;
                const all = [];
                let columns = null;
                let usn = '';
                while (offset < total) {
                    // eslint-disable-next-line no-await-in-loop
                    const res = await fetch(`/api/admin/site/eligibility/${listId}/rows?offset=${offset}&limit=5000`, { cache: 'no-store' });
                    if (res.status === 401) { unauthorized(); return; }
                    // eslint-disable-next-line no-await-in-loop
                    const json = await res.json().catch(() => null);
                    if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not open the list.');
                    if (!live) return;
                    if (!columns) {
                        columns = json.columns.map((name) => ({ id: nextKey(), name, orig: name }));
                        usn = columns.find((c) => c.name === json.usnColumn)?.id || '';
                    }
                    json.rows.forEach((r) => all.push({ k: nextKey(), v: Object.fromEntries(columns.map((c, i) => [c.id, r[i] ?? '']))}));
                    total = json.total;
                    offset += json.rows.length;
                    setProgress({ done: offset, total });
                    if (!json.rows.length) break;
                }
                if (!live) return;
                setCols(columns);
                setUsnId(usn);
                setRows(all);
            } catch (e) {
                if (live) setProblem(e.message || 'Could not open the list.');
            }
        })();
        return () => { live = false; };
    }, [listId]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Closing ──
    const close = useCallback(() => {
        if (saving) return;
        if (dirty && !window.confirm('Discard your changes to the eligibility list?')) return;
        onClose();
    }, [dirty, saving, onClose]);

    useEffect(() => {
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', onKey); };
    }, [close]);

    // ── The list's health: rows without a USN, USNs listed twice ──
    const health = useMemo(() => {
        if (!cols) return { filled: 0, unique: 0, missing: new Set(), dup: new Set(), dupCount: 0 };
        const counts = new Map();
        const missing = new Set();
        let filled = 0;
        rows.forEach((r) => {
            if (isBlank(r, cols)) return;
            filled += 1;
            const u = usnId ? normalizeUsn(r.v[usnId]) : '';
            // A results sheet without a USN column has nothing to flag.
            if (!u) { if (usnId || !results) missing.add(r.k); }
            else counts.set(u, (counts.get(u) || 0) + 1);
        });
        const dupUsns = new Set([...counts].filter(([, n]) => n > 1).map(([u]) => u));
        const dup = new Set(rows.filter((r) => usnId && dupUsns.has(normalizeUsn(r.v[usnId]))).map((r) => r.k));
        return { filled, unique: counts.size, missing, dup, dupCount: dupUsns.size };
    }, [rows, cols, usnId, results]);

    // ── What is shown (search / problems only) ──
    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const out = [];
        rows.forEach((r, i) => {
            if (onlyIssues && !onlyIssues.has(r.k)) return;
            if (q && !(cols || []).some((c) => String(r.v[c.id] ?? '').toLowerCase().includes(q))) return;
            out.push(i);
        });
        return out;
    }, [rows, cols, query, onlyIssues, health]);
    const filtering = Boolean(query.trim()) || Boolean(onlyIssues);
    const toggleIssues = () => setOnlyIssues((on) => (on ? null : new Set([...health.missing, ...health.dup])));

    // ── Only the rows on screen are drawn ──
    useLayoutEffect(() => {
        const el = scrollRef.current;
        if (!el) return undefined;
        const measure = () => setView({ top: el.scrollTop, height: el.clientHeight });
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [cols]);
    const onScroll = (e) => {
        const { scrollTop } = e.currentTarget;
        setView((v) => (v.top === scrollTop ? v : { ...v, top: scrollTop }));
    };
    const first = Math.max(0, Math.floor(view.top / RH) - OVERSCAN);
    const last = Math.min(shown.length, Math.ceil((view.top + view.height) / RH) + OVERSCAN);

    // Focus a cell once it is drawn: { pos (in `shown`), col (index) }.
    useEffect(() => {
        const f = pendingFocus.current;
        if (!f) return;
        const el = scrollRef.current?.querySelector(`[data-pos="${f.pos}"][data-col="${f.col}"]`);
        if (el) { pendingFocus.current = null; el.focus(); el.select?.(); }
    });
    const focusCell = (pos, col) => {
        const el = scrollRef.current;
        if (!el || pos < 0 || pos >= shown.length || !cols || col < 0 || col >= cols.length) return;
        const head = RH; // the sticky heading row
        const y = pos * RH;
        if (y < el.scrollTop) el.scrollTop = y;
        else if (y + RH > el.scrollTop + el.clientHeight - head) el.scrollTop = y + RH - el.clientHeight + head + 4;
        pendingFocus.current = { pos, col };
        setView({ top: el.scrollTop, height: el.clientHeight });
    };

    // ── Editing ──
    const touch = () => { setDirty(true); setProblem(''); };
    const setCell = (rowIndex, colId, text) => {
        touch();
        setRows((prev) => {
            const next = prev.slice();
            next[rowIndex] = { ...prev[rowIndex], v: { ...prev[rowIndex].v, [colId]: text } };
            return next;
        });
    };
    const addRow = () => {
        if (rows.length >= L.rows) { setProblem(`At most ${fmt(L.rows)} rows.`); return; }
        touch();
        setQuery(''); setOnlyIssues(null);
        setRows((prev) => [...prev, { k: nextKey(), v: {} }]);
        // after it renders: scroll to the end and type into its first cell
        window.requestAnimationFrame(() => {
            const el = scrollRef.current;
            if (!el) return;
            el.scrollTop = el.scrollHeight;
            pendingFocus.current = { pos: rows.length, col: 0 };
            setView({ top: el.scrollTop, height: el.clientHeight });
        });
    };
    const deleteRow = (rowIndex) => {
        touch();
        setRows((prev) => prev.filter((_, i) => i !== rowIndex));
    };
    const renameCol = (id, name) => { touch(); setCols((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c))); };
    const addCol = () => {
        if (cols.length >= L.columns) { setProblem(`At most ${L.columns} columns.`); return; }
        touch();
        const taken = new Set(cols.map((c) => c.name.trim().toLowerCase()));
        let n = cols.length + 1;
        while (taken.has(`column ${n}`)) n += 1;
        const col = { id: nextKey(), name: `Column ${n}`, orig: null };
        setCols((prev) => [...prev, col]);
        window.requestAnimationFrame(() => {
            const input = document.getElementById(`wse-h-${col.id}`);
            input?.focus(); input?.select();
            if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
        });
    };
    const deleteCol = (col) => {
        if (col.id === usnId) return;
        const used = rows.filter((r) => String(r.v[col.id] ?? '').trim()).length;
        if (used && !window.confirm(`Delete the column “${col.name || 'Untitled'}” and its ${fmt(used)} value${used === 1 ? '' : 's'}?`)) return;
        touch();
        setCols((prev) => prev.filter((c) => c.id !== col.id));
    };
    const makeUsn = (id) => { touch(); setUsnId(id); };

    // Moving between rows from the keyboard, like a spreadsheet.
    const onCellKey = (e, pos, col) => {
        if (e.key === 'Enter' || (e.key === 'ArrowDown' && !e.altKey)) {
            e.preventDefault();
            focusCell(e.key === 'Enter' && e.shiftKey ? pos - 1 : pos + 1, col);
        } else if (e.key === 'ArrowUp' && !e.altKey) {
            e.preventDefault();
            focusCell(pos - 1, col);
        }
    };

    // Pasting a block copied from Excel fills the cells from here down / across
    // (adding rows at the end when it runs past the last one).
    const onCellPaste = (e, pos, col) => {
        const text = e.clipboardData?.getData('text/plain') ?? '';
        if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return; // one value: normal paste
        e.preventDefault();
        const lines = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
        touch();
        let skipped = 0;
        setRows((prev) => {
            const next = prev.slice();
            lines.forEach((cells, r) => {
                let idx;
                if (pos + r < shown.length) idx = shown[pos + r];
                else if (!filtering && next.length < L.rows) { next.push({ k: nextKey(), v: {} }); idx = next.length - 1; }
                else { skipped += 1; return; }
                const v = { ...next[idx].v };
                cells.forEach((val, c) => { if (cols[col + c]) v[cols[col + c].id] = val.trim().slice(0, L.cell); });
                next[idx] = { ...next[idx], v };
            });
            return next;
        });
        const wide = Math.max(...lines.map((l) => l.length));
        if (col + wide > cols.length) setProblem(`Pasted ${lines.length} row${lines.length === 1 ? '' : 's'}; ${col + wide - cols.length} column${col + wide - cols.length === 1 ? ' was' : 's were'} past the last column and left out — add columns first to paste them.`);
        else if (skipped) setProblem(`${skipped} pasted row${skipped === 1 ? ' was' : 's were'} left out while the list is filtered — clear the search to paste new rows.`);
    };

    // ── Apply ──
    const apply = async () => {
        if (!cols || saving) return;
        const names = cols.map((c) => c.name.trim());
        const blankHead = names.findIndex((n) => !n);
        if (blankHead >= 0) { setProblem(`Column ${blankHead + 1} needs a heading.`); document.getElementById(`wse-h-${cols[blankHead].id}`)?.focus(); return; }
        const lower = names.map((n) => n.toLowerCase());
        const twice = lower.findIndex((n, i) => lower.indexOf(n) !== i);
        if (twice >= 0) { setProblem(`Two columns are called “${names[twice]}”. Please give each column its own heading.`); document.getElementById(`wse-h-${cols[twice].id}`)?.focus(); return; }
        if (!results && (!usnId || !cols.some((c) => c.id === usnId))) { setProblem('Choose which column holds the USN (click “Set as USN” on a column).'); return; }
        if (!health.filled) { setProblem('The list has no candidates. Add at least one row.'); return; }
        setSaving(true); setProblem('');
        try {
            const payload = {
                columns: names,
                usnColumn: cols.find((c) => c.id === usnId)?.name.trim() || '',
                ...(results ? { usnOptional: true } : {}),
                rows: rows.filter((r) => !isBlank(r, cols)).map((r) => cols.map((c) => String(r.v[c.id] ?? ''))),
            };
            const { body, headers } = await gzipBody(JSON.stringify(payload));
            const res = await fetch(`/api/admin/site/eligibility/${listId}/rows`, { method: 'PUT', headers, body });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not save the list.');
            // Renamed columns, so the builder can keep "Name" / "Branch" / shown details.
            const renames = Object.fromEntries(cols.filter((c) => c.orig && c.orig !== c.name.trim()).map((c) => [c.orig, c.name.trim()]));
            onApply(json.list, renames);
        } catch (e) {
            setProblem(e.message || 'Could not save the list.');
        } finally {
            setSaving(false);
        }
    };

    if (!mounted) return null;
    const template = cols ? `56px repeat(${cols.length}, minmax(150px, 1fr)) 44px` : '';
    const loadingNow = !cols && !problem;

    return createPortal(
        <div className="web-sheet-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
            <div className="web-sheet" role="dialog" aria-modal="true" aria-labelledby="wse-title">
                <header className="web-sheet-head">
                    <div className="web-sheet-title">
                        <strong id="wse-title">{results ? 'Edit results' : 'Edit eligibility list'}</strong>
                        {results
                            ? <span>{fileName || 'Results'}{cols && <> · <b>{fmt(health.filled)}</b> shortlisted · {cols.length} column{cols.length === 1 ? '' : 's'}</>}</span>
                            : <span>{fileName || 'Eligibility list'}{cols && <> · <b>{fmt(health.unique)}</b> eligible · {fmt(health.filled)} row{health.filled === 1 ? '' : 's'} · {cols.length} column{cols.length === 1 ? '' : 's'}</>}</span>}
                    </div>
                    <button type="button" className="evm-icon-btn" onClick={close} aria-label="Close" title="Close"><IconX /></button>
                </header>

                {cols && (
                    <div className="web-sheet-tools">
                        <input
                            type="search"
                            className="web-sheet-search"
                            placeholder="Search USN, name, branch…"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            aria-label="Search the list"
                        />
                        {(health.missing.size > 0 || health.dupCount > 0 || onlyIssues) && (
                            <button type="button" className={`web-sheet-issues${onlyIssues ? ' is-on' : ''}${health.missing.size + health.dupCount === 0 ? ' is-fixed' : ''}`} onClick={toggleIssues} aria-pressed={Boolean(onlyIssues)}>
                                <IconAlert />
                                {health.missing.size > 0 && <span>{fmt(health.missing.size)} without USN</span>}
                                {health.dupCount > 0 && <span>{fmt(health.dupCount)} USN{health.dupCount === 1 ? '' : 's'} listed twice</span>}
                                {health.missing.size + health.dupCount === 0 && <span>All fixed</span>}
                                <em>{onlyIssues ? 'Show all rows' : 'Show only these'}</em>
                            </button>
                        )}
                        <span className="web-sheet-tools-gap" />
                        {filtering && <span className="web-sheet-count">{fmt(shown.length)} shown</span>}
                        <button type="button" className="dash-btn" onClick={addCol}><IconPlus /> Column</button>
                        <button type="button" className="dash-btn" onClick={addRow}><IconPlus /> Row</button>
                    </div>
                )}

                <div className="web-sheet-body">
                    {loadingNow && (
                        <div className="web-sheet-loading" role="status">
                            <span className="web-att-spin" aria-hidden="true" />
                            Opening the list{progress.total ? ` · ${fmt(progress.done)} of ${fmt(progress.total)} rows` : '…'}
                        </div>
                    )}
                    {cols && (
                        <div className="web-sheet-scroll" ref={scrollRef} onScroll={onScroll}>
                            <div className="web-sheet-grid" style={{ '--cols': template, height: RH * (shown.length + 1), minWidth: 100 + cols.length * 150 }} role="grid" aria-rowcount={shown.length + 1} aria-colcount={cols.length}>
                                <div className="web-sheet-row is-head" role="row">
                                    <span className="web-sheet-num" aria-hidden="true">#</span>
                                    {cols.map((c) => {
                                        const isUsn = c.id === usnId;
                                        return (
                                            <div key={c.id} className={`web-sheet-th${isUsn ? ' is-usn' : ''}`} role="columnheader">
                                                <input
                                                    id={`wse-h-${c.id}`}
                                                    value={c.name}
                                                    maxLength={L.header}
                                                    onChange={(e) => renameCol(c.id, e.target.value)}
                                                    aria-label="Column heading"
                                                    placeholder="Heading"
                                                />
                                                {isUsn
                                                    ? <em className="web-sheet-usn" title="Students type this to register">USN</em>
                                                    : <button type="button" className="web-sheet-setusn" onClick={() => makeUsn(c.id)} title="Use this column as the USN">Set as USN</button>}
                                                <button
                                                    type="button"
                                                    className="web-sheet-delcol"
                                                    onClick={() => deleteCol(c)}
                                                    disabled={isUsn}
                                                    aria-label={`Delete column ${c.name}`}
                                                    title={isUsn ? 'This is the USN column — set another column as USN first' : 'Delete column'}
                                                >
                                                    <IconX />
                                                </button>
                                            </div>
                                        );
                                    })}
                                    <span aria-hidden="true" />
                                </div>
                                {shown.slice(first, last).map((rowIndex, j) => {
                                    const pos = first + j;
                                    const r = rows[rowIndex];
                                    const miss = health.missing.has(r.k);
                                    const dup = health.dup.has(r.k);
                                    return (
                                        <div key={r.k} className={`web-sheet-row${miss || dup ? ' has-issue' : ''}`} role="row" style={{ transform: `translateY(${(pos + 1) * RH}px)` }}>
                                            <span className="web-sheet-num">{rowIndex + 1}</span>
                                            {cols.map((c, ci) => {
                                                const isUsn = c.id === usnId;
                                                return (
                                                    <input
                                                        key={c.id}
                                                        className={`web-sheet-cell${isUsn ? ' is-usn' : ''}${isUsn && miss ? ' is-missing' : ''}${isUsn && dup ? ' is-dup' : ''}`}
                                                        value={r.v[c.id] ?? ''}
                                                        maxLength={L.cell}
                                                        data-pos={pos}
                                                        data-col={ci}
                                                        onChange={(e) => setCell(rowIndex, c.id, e.target.value)}
                                                        onKeyDown={(e) => onCellKey(e, pos, ci)}
                                                        onPaste={(e) => onCellPaste(e, pos, ci)}
                                                        aria-label={`${c.name}, row ${rowIndex + 1}`}
                                                        title={isUsn && miss ? 'No USN — this row cannot register' : isUsn && dup ? 'This USN is on the list more than once' : undefined}
                                                    />
                                                );
                                            })}
                                            <button type="button" className="web-sheet-delrow" onClick={() => deleteRow(rowIndex)} aria-label={`Delete row ${rowIndex + 1}`} title="Delete row"><IconX /></button>
                                        </div>
                                    );
                                })}
                            </div>
                            {shown.length === 0 && <p className="web-sheet-empty">{filtering ? 'No rows match.' : 'No rows yet — click “+ Row”.'}</p>}
                        </div>
                    )}
                </div>

                <footer className="web-sheet-foot">
                    {problem
                        ? <span className="web-sheet-problem" role="alert"><IconAlert /> {problem}</span>
                        : <span className="web-sheet-hint">Tip: paste rows straight from Excel · Enter moves down · empty rows are left out</span>}
                    <span className="web-sheet-tools-gap" />
                    <button type="button" className="dash-btn" onClick={close} disabled={saving}>Cancel</button>
                    <button type="button" className="dash-btn dash-btn--primary" onClick={apply} disabled={!cols || saving || !dirty}>
                        {saving ? 'Saving…' : 'Apply changes'}
                    </button>
                </footer>
            </div>
        </div>,
        document.body
    );
}
