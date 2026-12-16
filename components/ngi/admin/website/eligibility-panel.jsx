'use client';

import { useEffect, useRef, useState } from 'react';
import { useAdmin } from '../admin-context';
import { IconUpload, IconAlert } from '../../dashboard/dashboard-icons';
import { IconPencil } from '../catalog/catalog-fields';
import EligibilitySheetEditor from './eligibility-sheet-editor';

// Admin → Website → Selection Process → Registration form → "Eligible
// candidates only": drop the Excel of eligible candidates, say which column is
// the USN (and the name / branch), and pick what a student sees about
// themselves once their USN matches. Stored by lib/eligibility-store.js.

const fmt = (n) => Number(n || 0).toLocaleString('en-IN');

const IconSheet = () => (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M8 13h8M8 17h8M12 11v8" />
    </svg>
);

/** The builder's eligibility value from an uploaded / re-keyed list summary. */
const fromList = (list, keep = {}) => {
    const has = (c) => (c && list.columns.includes(c) ? c : '');
    const nameColumn = has(keep.nameColumn) || has(list.guess?.nameColumn);
    const branchColumn = has(keep.branchColumn) || has(list.guess?.branchColumn);
    const show = (keep.showColumns || []).filter((c) => list.columns.includes(c));
    return {
        listId: list.listId,
        fileName: list.fileName,
        count: list.count,
        columns: list.columns,
        usnColumn: list.usnColumn || '',
        nameColumn,
        branchColumn,
        showColumns: show.length || keep.showColumns ? show : [nameColumn, branchColumn].filter(Boolean),
    };
};

export default function EligibilityPanel({ value, onChange, errors = {}, registrations = 0 }) {
    const { unauthorized } = useAdmin();
    const [summary, setSummary] = useState(null);
    const [busy, setBusy] = useState('');
    const [problem, setProblem] = useState('');
    const [over, setOver] = useState(false);
    const [editing, setEditing] = useState(false);
    const [edited, setEdited] = useState(false);
    const inputRef = useRef(null);
    const listId = value?.listId || '';

    // Opening a saved process: fetch what the list holds (columns, first rows…).
    useEffect(() => {
        if (!listId || summary?.listId === listId) return undefined;
        let live = true;
        (async () => {
            try {
                const res = await fetch(`/api/admin/site/eligibility/${listId}`, { cache: 'no-store' });
                if (res.status === 401) { unauthorized(); return; }
                const json = await res.json().catch(() => null);
                if (!live) return;
                if (json?.success) setSummary(json.list);
                else setProblem(json?.message || 'Could not read the eligibility list.');
            } catch { if (live) setProblem('Could not read the eligibility list.'); }
        })();
        return () => { live = false; };
    }, [listId]); // eslint-disable-line react-hooks/exhaustive-deps

    const upload = async (file) => {
        if (!file || busy) return;
        if (!/\.(xlsx|csv|xls)$/i.test(file.name)) { setProblem('Please choose an Excel (.xlsx) or CSV file.'); return; }
        if (listId && registrations && !window.confirm(`${registrations} student${registrations === 1 ? ' has' : 's have'} already registered. Replace the eligibility list? Their registrations are kept; anyone not on the new list shows as “Registered · not on list”.`)) return;
        setBusy('upload'); setProblem('');
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await fetch('/api/admin/site/eligibility', { method: 'POST', body: fd });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not read that file.');
            setSummary(json.list);
            setEdited(false);
            onChange(fromList(json.list, listId ? value : {}));
        } catch (e) {
            setProblem(e.message);
        } finally {
            setBusy('');
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    const changeUsn = async (column) => {
        if (!column || column === value.usnColumn) return;
        setBusy('usn'); setProblem('');
        try {
            const res = await fetch(`/api/admin/site/eligibility/${listId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usnColumn: column }) });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not change the USN column.');
            setSummary(json.list);
            onChange(fromList(json.list, value));
        } catch (e) {
            setProblem(e.message);
        } finally {
            setBusy('');
        }
    };

    // The edited sheet came back as an updated list: keep the admin's choices,
    // following any column they renamed.
    const applyEdit = (list, renames = {}) => {
        const ren = (c) => (c && renames[c]) || c;
        const keep = { ...value, nameColumn: ren(value.nameColumn), branchColumn: ren(value.branchColumn), showColumns: (value.showColumns || []).map(ren) };
        setSummary(list);
        onChange(fromList(list, keep));
        setEditing(false);
        setEdited(true);
        setProblem('');
    };

    const set = (patch) => onChange({ ...value, ...patch });
    const toggleShow = (c) => set({ showColumns: value.showColumns.includes(c) ? value.showColumns.filter((x) => x !== c) : [...value.showColumns, c] });
    const err = errors['registration.eligibility'];
    const usnErr = errors['registration.eligibility.usnColumn'];

    const drop = (
        <div
            className={`web-elig-drop${over ? ' is-over' : ''}${busy === 'upload' ? ' is-busy' : ''}${err ? ' has-error' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files?.[0]); }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
            id="wr-elig-drop"
        >
            <span className="web-elig-drop-icon"><IconUpload /></span>
            <strong>{busy === 'upload' ? 'Reading the sheet…' : listId ? 'Drop a new Excel to replace the list' : 'Drop the eligibility Excel here'}</strong>
            <span>or click to choose a file · .xlsx or .csv · up to 4 MB</span>
            <span className="web-elig-drop-tip">First row = column headings (USN, Name, Branch, CGPA…), then one candidate per row.</span>
        </div>
    );

    return (
        <div className="web-elig" id="wr-elig">
            <input ref={inputRef} type="file" accept=".xlsx,.csv,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden onChange={(e) => upload(e.target.files?.[0])} />

            {!listId && drop}

            {listId && (
                <>
                    <div className="web-elig-file">
                        <span className="web-elig-file-icon"><IconSheet /></span>
                        <div className="web-elig-file-text">
                            <strong>{value.fileName || 'Eligibility list'}</strong>
                            <span>
                                <b>{fmt(value.count)}</b> eligible candidate{value.count === 1 ? '' : 's'} · {value.columns.length} columns
                                {summary && summary.rows !== summary.count && <> · {fmt(summary.rows)} rows in the sheet</>}
                            </span>
                        </div>
                        <div className="web-elig-file-actions">
                            <button type="button" className="dash-btn" id="wr-elig-edit" disabled={Boolean(busy)} onClick={() => setEditing(true)}><IconPencil /> Edit</button>
                            <button type="button" className="dash-btn" disabled={Boolean(busy)} onClick={() => inputRef.current?.click()}><IconUpload /> {busy === 'upload' ? 'Uploading…' : 'Replace'}</button>
                        </div>
                    </div>

                    {edited && (
                        <div className="web-elig-edited" role="status">
                            List updated. Click <b>“Save Changes”</b> to put it live — until then students are checked against the list the process was last saved with.
                        </div>
                    )}

                    {summary && (summary.missingUsn > 0 || summary.duplicates?.length > 0) && (
                        <div className="web-elig-warn" role="status">
                            <IconAlert />
                            <div>
                                {summary.missingUsn > 0 && <p><b>{fmt(summary.missingUsn)}</b> row{summary.missingUsn === 1 ? ' has' : 's have'} no {value.usnColumn || 'USN'} — {summary.missingUsn === 1 ? 'that row' : 'those rows'} cannot register.</p>}
                                {summary.duplicates?.length > 0 && <p><b>{summary.duplicates.length}</b> {value.usnColumn || 'USN'}{summary.duplicates.length === 1 ? ' appears' : 's appear'} more than once (counted once): {summary.duplicates.slice(0, 6).join(', ')}{summary.duplicates.length > 6 ? '…' : ''}</p>}
                            </div>
                        </div>
                    )}

                    <div className="web-elig-map">
                        <div className="ann-field">
                            <label htmlFor="wr-elig-usn">USN column <span className="req">*</span></label>
                            <select id="wr-elig-usn" className="cat-select" value={value.usnColumn} disabled={busy === 'usn'} onChange={(e) => changeUsn(e.target.value)}>
                                {!value.usnColumn && <option value="">Choose…</option>}
                                {value.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <span className="cat-help">{busy === 'usn' ? 'Re-reading the list…' : 'Students type this to register. Only a match on the list is accepted.'}</span>
                            {usnErr && <span className="ann-error">{usnErr}</span>}
                        </div>
                        <div className="ann-field">
                            <label htmlFor="wr-elig-name">Name column <span className="ann-optional">(optional)</span></label>
                            <select id="wr-elig-name" className="cat-select" value={value.nameColumn} onChange={(e) => set({ nameColumn: e.target.value })}>
                                <option value="">— none —</option>
                                {value.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <span className="cat-help">Greets the student by name once their USN matches.</span>
                        </div>
                        <div className="ann-field">
                            <label htmlFor="wr-elig-branch">Branch column <span className="ann-optional">(optional)</span></label>
                            <select id="wr-elig-branch" className="cat-select" value={value.branchColumn} onChange={(e) => set({ branchColumn: e.target.value })}>
                                <option value="">— none —</option>
                                {value.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <span className="cat-help">Used for the branch-wise counts and filter in Registrations.</span>
                        </div>
                    </div>

                    <div className="web-elig-show">
                        <div className="web-elig-show-head">
                            <strong>Show these details to the student</strong>
                            <span>After the {value.usnColumn || 'USN'} matches, the form shows them so the student can confirm it is them. Every column is saved with the registration either way.</span>
                        </div>
                        <div className="web-elig-chips" role="group" aria-label="Details shown to the student">
                            {value.columns.filter((c) => c !== value.usnColumn).map((c) => {
                                const on = value.showColumns.includes(c);
                                return (
                                    <button key={c} type="button" className={`web-elig-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleShow(c)}>
                                        <i aria-hidden="true">{on ? '✓' : '+'}</i>{c}
                                    </button>
                                );
                            })}
                        </div>
                        <span className="cat-help">Anyone who types a USN on the list sees these, so leave out private details such as phone numbers.</span>
                    </div>

                    {summary?.preview?.length > 0 && (
                        <div className="web-elig-preview">
                            <div className="web-elig-preview-head">First {summary.preview.length} rows of the sheet</div>
                            <div className="web-regs-table-wrap">
                                <table className="web-regs-table">
                                    <thead>
                                        <tr>
                                            {value.columns.map((c) => (
                                                <th key={c} scope="col" className={c === value.usnColumn ? 'is-usn' : c === value.branchColumn || c === value.nameColumn ? 'is-mapped' : ''}>
                                                    {c}
                                                    {c === value.usnColumn && <em>USN</em>}
                                                    {c === value.nameColumn && <em>Name</em>}
                                                    {c === value.branchColumn && <em>Branch</em>}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {summary.preview.map((r, i) => (
                                            // eslint-disable-next-line react/no-array-index-key
                                            <tr key={i}>{value.columns.map((c) => <td key={c} className={c === value.usnColumn ? 'is-usn' : ''}>{r[c] || <span className="web-regs-blank">—</span>}</td>)}</tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}

            {editing && listId && (
                <EligibilitySheetEditor
                    listId={listId}
                    fileName={value.fileName}
                    onApply={applyEdit}
                    onClose={() => setEditing(false)}
                />
            )}

            {(problem || err) && (
                <div className="ann-form-banner error web-elig-problem" role="alert"><IconAlert /><span>{problem || err}</span></div>
            )}
        </div>
    );
}
