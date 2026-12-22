'use client';

import { useEffect, useRef, useState } from 'react';
import { useAdmin } from '../admin-context';
import { IconUpload, IconAlert } from '../../dashboard/dashboard-icons';
import { IconPencil, IconX } from '../catalog/catalog-fields';
import { PROCESS_LIMITS } from '../../../../lib/site-schema';
import EligibilitySheetEditor from './eligibility-sheet-editor';

// Admin → Website → Selection Process → a stage → "Results": drop the Excel of
// students shortlisted in this stage. The website then shows a "Results"
// button on the stage; it opens the list (only the columns picked here).
// Stored like an eligibility list (lib/eligibility-store.js), so a sheet can
// be edited in place, and nothing changes on the site until "Save Changes".

const fmt = (n) => Number(n || 0).toLocaleString('en-IN');

const IconTrophy = () => (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
);

/** Columns shown on the website when none were picked: USN, name, branch — else the first three. */
const defaultShow = (list) => {
    const g = list.guess || {};
    const picked = [...new Set([list.usnColumn || g.usnColumn, g.nameColumn, g.branchColumn].filter((c) => c && list.columns.includes(c)))];
    return picked.length ? picked : list.columns.slice(0, 3);
};

/** The stage's results value from an uploaded / edited list summary. */
const fromList = (list, keep = null) => {
    const show = (keep?.show || []).filter((c) => list.columns.includes(c));
    return {
        listId: list.listId,
        fileName: list.fileName,
        count: list.rows,
        columns: list.columns,
        usnColumn: list.usnColumn || '',
        show: show.length ? show : defaultShow(list),
        note: keep?.note || '',
    };
};

export default function StageResultsField({ id, value, onChange, error, noteError, stageName, isFinal = false }) {
    const { unauthorized } = useAdmin();
    const [summary, setSummary] = useState(null);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    const [over, setOver] = useState(false);
    const [editing, setEditing] = useState(false);
    const [changed, setChanged] = useState(''); // '' | 'added' | 'updated'
    const inputRef = useRef(null);
    const listId = value?.listId || '';

    // A saved stage: fetch the first rows (for the preview) and the row count.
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
                else setProblem(json?.message || 'Could not read the results sheet.');
            } catch { if (live) setProblem('Could not read the results sheet.'); }
        })();
        return () => { live = false; };
    }, [listId]); // eslint-disable-line react-hooks/exhaustive-deps

    const upload = async (file) => {
        if (!file || busy) return;
        if (!/\.(xlsx|csv|xls)$/i.test(file.name)) { setProblem('Please choose an Excel (.xlsx) or CSV file.'); return; }
        setBusy(true); setProblem('');
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await fetch('/api/admin/site/eligibility', { method: 'POST', body: fd });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not read that file.');
            setSummary(json.list);
            // Replacing keeps the message and (where the columns match) the picked columns.
            onChange(fromList(json.list, value));
            setChanged(listId ? 'updated' : 'added');
        } catch (e) {
            setProblem(e.message);
        } finally {
            setBusy(false);
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    const applyEdit = (list, renames = {}) => {
        const ren = (c) => (c && renames[c]) || c;
        setSummary(list);
        onChange(fromList(list, { ...value, show: (value.show || []).map(ren) }));
        setEditing(false);
        setChanged('updated');
        setProblem('');
    };

    const remove = () => {
        if (!window.confirm(`Take the results off “${stageName || 'this stage'}”? The Results button disappears from the website once you click “Save Changes”.`)) return;
        onChange(null);
        setSummary(null);
        setChanged('');
        setProblem('');
    };

    const set = (patch) => onChange({ ...value, ...patch });
    const toggle = (c) => set({ show: value.show.includes(c) ? value.show.filter((x) => x !== c) : value.columns.filter((x) => x === c || value.show.includes(x)) });

    return (
        <div className="ann-field web-res" id={id}>
            {/* The final stage's list is the selection itself — on the website its
                button reads “Selected Students” and opens with confetti (stage-results.jsx). */}
            <label>{isFinal ? 'Selected Students' : 'Results'} <span className="ann-optional">{isFinal ? '(optional — the final list; on the website it opens with a confetti reveal)' : '(optional — the students shortlisted in this stage)'}</span></label>
            <input ref={inputRef} type="file" accept=".xlsx,.csv,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden onChange={(e) => upload(e.target.files?.[0])} />

            {!listId && (
                <div
                    className={`web-elig-drop web-res-drop${over ? ' is-over' : ''}${busy ? ' is-busy' : ''}${error ? ' has-error' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                    onDragLeave={() => setOver(false)}
                    onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files?.[0]); }}
                    onClick={() => inputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
                >
                    <span className="web-elig-drop-icon"><IconUpload /></span>
                    <strong>{busy ? 'Reading the sheet…' : 'Drop the results Excel here'}</strong>
                    <span>or click to choose · .xlsx or .csv · {isFinal ? 'a “Selected Students” button then shows on this stage' : 'a “Results” button then shows on this stage'}</span>
                </div>
            )}

            {listId && (
                <>
                    <div className="web-elig-file web-res-file">
                        <span className="web-elig-file-icon"><IconTrophy /></span>
                        <div className="web-elig-file-text">
                            <strong>{value.fileName || 'Results'}</strong>
                            <span><b>{fmt(value.count)}</b> shortlisted · {value.columns.length} column{value.columns.length === 1 ? '' : 's'}</span>
                        </div>
                        <div className="web-elig-file-actions">
                            <button type="button" className="dash-btn web-res-edit" disabled={busy} onClick={() => setEditing(true)}><IconPencil /> Edit</button>
                            <button type="button" className="dash-btn web-res-replace" disabled={busy} onClick={() => inputRef.current?.click()}><IconUpload /> {busy ? 'Uploading…' : 'Replace'}</button>
                            <button type="button" className="evm-icon-btn is-danger web-res-remove" disabled={busy} onClick={remove} aria-label="Remove the results" title="Remove the results"><IconX /></button>
                        </div>
                    </div>

                    {changed && (
                        <div className="web-elig-edited" role="status">
                            Results {changed}. Click <b>“Save Changes”</b> to put them on the website.
                        </div>
                    )}

                    <div className="web-elig-show web-res-show">
                        <div className="web-elig-show-head">
                            <strong>Show these columns on the website</strong>
                            <span>Anyone can open the results, so leave out private details such as phone numbers or marks you don’t want public.</span>
                        </div>
                        <div className="web-elig-chips" role="group" aria-label="Columns shown with the results">
                            {value.columns.map((c) => {
                                const on = value.show.includes(c);
                                return (
                                    <button key={c} type="button" className={`web-elig-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggle(c)}>
                                        <i aria-hidden="true">{on ? '✓' : '+'}</i>{c}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="web-res-note">
                        <label htmlFor={`${id}-note`}>Message with the results <span className="ann-optional">(optional)</span><span className="evm-count">{(value.note || '').length}/{PROCESS_LIMITS.resultsNote.max}</span></label>
                        <input
                            id={`${id}-note`}
                            type="text"
                            maxLength={PROCESS_LIMITS.resultsNote.max}
                            placeholder="e.g. Shortlisted students: Round 2 is on Sat, 20 Dec at 10 AM in Lab 3."
                            value={value.note || ''}
                            onChange={(e) => set({ note: e.target.value })}
                        />
                        {noteError && <span className="ann-error">{noteError}</span>}
                    </div>

                    {summary?.preview?.length > 0 && value.show.length > 0 && (
                        <div className="web-elig-preview">
                            <div className="web-elig-preview-head">As it shows on the website — first {Math.min(summary.preview.length, 4)} of {fmt(value.count)}</div>
                            <div className="web-regs-table-wrap">
                                <table className="web-regs-table">
                                    <thead><tr><th scope="col">#</th>{value.show.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
                                    <tbody>
                                        {summary.preview.slice(0, 4).map((r, i) => (
                                            // eslint-disable-next-line react/no-array-index-key
                                            <tr key={i}><td>{i + 1}</td>{value.show.map((c) => <td key={c}>{r[c] || <span className="web-regs-blank">—</span>}</td>)}</tr>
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
                    results
                    listId={listId}
                    fileName={value.fileName}
                    onApply={applyEdit}
                    onClose={() => setEditing(false)}
                />
            )}

            {(problem || error) && (
                <div className="ann-form-banner error web-elig-problem" role="alert"><IconAlert /><span>{problem || error}</span></div>
            )}
        </div>
    );
}
