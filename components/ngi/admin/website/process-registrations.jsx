'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { answerText } from '../../../../lib/process-form-schema';
import { buildReport, compareValues, STATUS } from '../../../../lib/registration-report';
import { useAdmin } from '../admin-context';
import { IconDownload, IconRefresh, IconSearch, IconTrash, IconAlert, IconInbox } from '../../dashboard/dashboard-icons';

// Admin → Website → Selection Process → "Registrations" of one process.
//
// Eligibility-based: every candidate on the list with a Status column
// (Registered / Not registered), counts per branch, filters by status and
// branch, any column sortable, and two downloads — the registered students
// only, or the whole list compared (with Status, to filter in Excel).
// Open registration: every student who registered, the same way.
// The rows are built by lib/registration-report.js — the same code the Excel
// download uses, so the screen and the file always agree.

const PAGE = 100;
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');

const formatIST = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

const STATUS_ORDER = { registered: 0, extra: 1, not: 2 };

const SortIcon = ({ dir }) => (
    <svg viewBox="0 0 10 14" width="9" height="13" aria-hidden="true" className={`web-sort-icon${dir ? ` is-${dir}` : ''}`}>
        <path d="M5 1 9 5.5H1z" className="up" /><path d="M5 13 1 8.5h8z" className="down" />
    </svg>
);

export default function ProcessRegistrations({ process, onBack, onCountChange }) {
    const { unauthorized } = useAdmin();
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const [branch, setBranch] = useState('');
    const [sort, setSort] = useState(null); // { col, dir: 'asc' | 'desc' }
    const [shown, setShown] = useState(PAGE);
    const [busyId, setBusyId] = useState(null);

    const load = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const res = await fetch(`/api/admin/site/processes/${process.id}/registrations`, { cache: 'no-store' });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.message || 'Could not load the registrations.');
            setData(json);
            onCountChange?.(json.rows.length);
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    }, [process.id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { load(); }, [load]);

    const elig = data?.mode === 'eligibility';
    const report = useMemo(() => buildReport(data), [data]);
    const e = data?.eligibility;

    // Columns of the table, each with how to read its value for sorting.
    const columns = useMemo(() => {
        if (!data) return [];
        const cols = [];
        if (elig) {
            cols.push({ id: '__status', label: 'Status', get: (x) => STATUS_ORDER[x.status], numeric: true });
            cols.push({ id: '__usn', label: e.usnColumn || 'USN', get: (x) => x.usn, usn: true });
            e.columns.filter((c) => c !== e.usnColumn).forEach((c) => cols.push({ id: `s:${c}`, label: c, get: (x) => x.data?.[c] ?? '', sheet: true }));
        }
        cols.push({ id: '__id', label: 'Registration ID', get: (x) => x.reg?.registrationId || '', code: true });
        data.questions.forEach((q) => cols.push({ id: `q:${q.id}`, label: q.label, removed: q.removed, get: (x) => (x.reg ? answerText(q, x.reg.answers?.[q.id]) : ''), q }));
        cols.push({ id: '__at', label: 'Registered', get: (x) => (x.reg?.createdAt ? new Date(x.reg.createdAt).getTime() : null), numeric: true, when: true });
        return cols;
    }, [data, elig, e]);

    const filtered = useMemo(() => {
        let list = report.records;
        if (status === 'registered') list = list.filter((x) => x.status !== 'not');
        if (status === 'not') list = list.filter((x) => x.status === 'not');
        if (branch) list = list.filter((x) => x.branch === branch);
        const q = query.trim().toLowerCase();
        if (q) list = list.filter((x) => columns.some((c) => String(c.get(x) ?? '').toLowerCase().includes(q)));
        const s = sort || (elig ? null : { col: '__at', dir: 'desc' });
        if (s) {
            const col = columns.find((c) => c.id === s.col);
            if (col) {
                const mul = s.dir === 'desc' ? -1 : 1;
                list = [...list].sort((a, b) => {
                    const va = col.get(a);
                    const vb = col.get(b);
                    const blankA = va === null || va === undefined || va === '';
                    const blankB = vb === null || vb === undefined || vb === '';
                    if (blankA || blankB) return blankA === blankB ? 0 : blankA ? 1 : -1; // blanks always last
                    return mul * (col.numeric ? va - vb : compareValues(va, vb));
                });
            }
        }
        return list;
    }, [report, status, branch, query, sort, columns, elig]);

    useEffect(() => { setShown(PAGE); }, [status, branch, query, sort]);

    const toggleSort = (col) => setSort((s) => {
        if (!s || s.col !== col) return { col, dir: 'asc' };
        if (s.dir === 'asc') return { col, dir: 'desc' };
        return null; // third click: back to the sheet's order
    });

    const remove = async (x) => {
        const r = x.reg;
        const name = x.name || r.answers?.['full-name'] || x.usn || r.registrationId;
        if (!window.confirm(`Delete the registration of ${name} (${r.registrationId})? ${elig ? 'They will show as “Not registered” again and can register again.' : 'This cannot be undone.'}`)) return;
        setBusyId(r.id);
        try {
            const res = await fetch(`/api/admin/site/processes/${process.id}/registrations/${r.id}`, { method: 'DELETE' });
            if (res.status === 401) { unauthorized(); return; }
            if (!res.ok) { setError('Could not delete that registration.'); return; }
            setData((d) => {
                const next = { ...d, rows: d.rows.filter((y) => y.id !== r.id) };
                onCountChange?.(next.rows.length);
                return next;
            });
        } finally {
            setBusyId(null);
        }
    };

    const download = (view) => {
        const p = new URLSearchParams({ format: 'xlsx', view });
        if (branch) p.set('branch', branch);
        if (view === 'comparison' && status !== 'all') p.set('status', status);
        return `/api/admin/site/processes/${process.id}/registrations?${p}`;
    };

    const t = report.totals;
    const branchRows = report.branches;
    const noBranches = branchRows.length <= 1 && (!branchRows[0] || branchRows[0].name === '—');
    const visible = filtered.slice(0, shown);
    const sortDir = (col) => (sort?.col === col ? sort.dir : null);
    const nothing = data && !report.records.length;

    return (
        <div className="web-regs">
            <div className="evm-list-head web-regs-head">
                <div className="web-regs-title">
                    <button type="button" className="ann-link-btn" onClick={onBack}>← All processes</button>
                    <strong>{process.name}</strong>
                    <span className="evm-help">
                        {!data ? 'Loading…' : elig
                            ? <>Eligible candidates only · list: {e.fileName || 'eligibility list'}</>
                            : <>Open registration · {fmt(data.rows.length)} registration{data.rows.length === 1 ? '' : 's'}</>}
                        {data?.truncated ? ' (showing the latest 20,000)' : ''}
                    </span>
                </div>
                <div className="web-regs-actions">
                    <button type="button" className="dash-btn" onClick={load} disabled={loading}><IconRefresh /> {loading ? 'Refreshing…' : 'Refresh'}</button>
                </div>
            </div>

            {error && <div className="ann-form-banner error" role="status"><IconAlert /><span>{error}</span></div>}

            {data && (
                <>
                    {/* ── The numbers ── */}
                    <div className={`web-regs-stats${elig ? '' : ' is-open'}`}>
                        {elig ? (
                            <>
                                <button type="button" className={`web-regs-stat${status === 'all' ? ' is-active' : ''}`} onClick={() => setStatus('all')}>
                                    <span>Eligible</span><strong>{fmt(t.eligible)}</strong><small>on the list</small>
                                </button>
                                <button type="button" className={`web-regs-stat is-green${status === 'registered' ? ' is-active' : ''}`} onClick={() => setStatus('registered')}>
                                    <span>Registered</span><strong>{fmt(t.registered)}</strong><small>{t.extra ? `+ ${fmt(t.extra)} not on the list` : 'from the list'}</small>
                                </button>
                                <button type="button" className={`web-regs-stat is-red${status === 'not' ? ' is-active' : ''}`} onClick={() => setStatus('not')}>
                                    <span>Not registered</span><strong>{fmt(t.not)}</strong><small>yet to register</small>
                                </button>
                                <div className="web-regs-stat is-rate">
                                    <span>Registration rate</span><strong>{t.rate}%</strong>
                                    <span className="web-regs-bar"><i style={{ width: `${Math.min(100, t.rate)}%` }} /></span>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="web-regs-stat is-green"><span>Registered</span><strong>{fmt(t.registered)}</strong><small>students</small></div>
                                <div className="web-regs-stat"><span>Branches</span><strong>{noBranches ? '—' : fmt(branchRows.length)}</strong><small>{data.branchFieldId ? 'from the Branch question' : 'no Branch question in the form'}</small></div>
                                <div className="web-regs-stat"><span>Today</span><strong>{fmt(data.rows.filter((r) => formatIST(r.createdAt).split(',')[0] === formatIST(new Date().toISOString()).split(',')[0]).length)}</strong><small>registered today</small></div>
                            </>
                        )}
                    </div>

                    {/* ── Branch by branch ── */}
                    {!noBranches && (
                        <div className="web-regs-branches">
                            <div className="web-regs-branches-head">
                                <strong>Branch-wise</strong>
                                <span>Click a branch to filter the table and the downloads.</span>
                            </div>
                            <div className="web-regs-table-wrap">
                                <table className="web-regs-table web-regs-branch-table">
                                    <thead>
                                        <tr>
                                            <th scope="col">Branch</th>
                                            {elig && <th scope="col" className="is-num">Eligible</th>}
                                            <th scope="col" className="is-num">Registered</th>
                                            {elig && <th scope="col" className="is-num">Not registered</th>}
                                            <th scope="col">{elig ? 'Registered %' : 'Share'}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {branchRows.map((b) => {
                                            const pct = elig ? (b.eligible ? Math.round((b.registered / b.eligible) * 1000) / 10 : 0) : (t.registered ? Math.round((b.registered / t.registered) * 1000) / 10 : 0);
                                            return (
                                                <tr key={b.name} className={branch === b.name ? 'is-active' : ''} onClick={() => setBranch(branch === b.name ? '' : b.name)}>
                                                    <td><button type="button" className="web-regs-branch-btn" aria-pressed={branch === b.name}>{b.name}</button></td>
                                                    {elig && <td className="is-num">{fmt(b.eligible)}</td>}
                                                    <td className="is-num is-green">{fmt(b.registered)}{b.extra ? <small> +{b.extra}</small> : null}</td>
                                                    {elig && <td className="is-num is-red">{fmt(b.eligible - b.registered)}</td>}
                                                    <td><span className="web-regs-pct"><span className="web-regs-bar"><i style={{ width: `${Math.min(100, pct)}%` }} /></span>{pct}%</span></td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    {elig && (
                                        <tfoot>
                                            <tr>
                                                <th scope="row">Total</th>
                                                <td className="is-num">{fmt(t.eligible)}</td>
                                                <td className="is-num is-green">{fmt(t.registered)}</td>
                                                <td className="is-num is-red">{fmt(t.not)}</td>
                                                <td>{t.rate}%</td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ── Filters + downloads ── */}
                    <div className="web-regs-toolbar">
                        {elig && (
                            <div className="web-seg web-regs-status" role="radiogroup" aria-label="Status">
                                {[['all', 'All eligible', t.eligible + t.extra], ['registered', 'Registered', t.registered + t.extra], ['not', 'Not registered', t.not]].map(([v, label, n]) => (
                                    <button key={v} type="button" role="radio" aria-checked={status === v} className={`${status === v ? 'is-active' : ''} is-${v}`} onClick={() => setStatus(v)}>
                                        {label} <b>{fmt(n)}</b>
                                    </button>
                                ))}
                            </div>
                        )}
                        {!noBranches && (
                            <select className="cat-select web-regs-branch-select" value={branch} onChange={(ev) => setBranch(ev.target.value)} aria-label="Branch">
                                <option value="">All branches</option>
                                {branchRows.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
                            </select>
                        )}
                        <div className="web-regs-search">
                            <IconSearch />
                            <input type="search" placeholder={elig ? `Search by ${e.usnColumn || 'USN'}, name, any column…` : 'Search by name, roll number, email, ID…'} value={query} onChange={(ev) => setQuery(ev.target.value)} aria-label="Search" />
                        </div>
                    </div>

                    <div className="web-regs-downloads">
                        <span className="web-regs-downloads-label">
                            <IconDownload /> Download Excel{branch ? <> · <b>{branch}</b> only</> : ''}
                        </span>
                        <a className={`dash-btn${!(t.registered + t.extra) ? ' is-disabled' : ''}`} href={download('registered')} aria-disabled={!(t.registered + t.extra)} onClick={(ev) => { if (!(t.registered + t.extra)) ev.preventDefault(); }}>
                            Registered students only
                        </a>
                        {elig && (
                            <a className="dash-btn dash-btn--primary" href={download('comparison')}>
                                Eligible vs registered{status !== 'all' ? ` (${status === 'not' ? 'not registered' : 'registered'})` : ''}
                            </a>
                        )}
                    </div>

                    {nothing && (
                        <div className="ann-history-empty web-regs-empty">
                            <IconInbox />
                            <span>No one has registered yet. Registrations appear here the moment a student submits the form.</span>
                        </div>
                    )}

                    {!nothing && (
                        <>
                            <div className="web-regs-count">
                                Showing <b>{fmt(Math.min(shown, filtered.length))}</b> of <b>{fmt(filtered.length)}</b>
                                {filtered.length !== report.records.length && <> (filtered from {fmt(report.records.length)})</>}
                                {sort && <> · sorted by <b>{columns.find((c) => c.id === sort.col)?.label}</b> {sort.dir === 'asc' ? '(A→Z / low→high)' : '(Z→A / high→low)'} <button type="button" className="ann-link-btn" onClick={() => setSort(null)}>Clear sort</button></>}
                            </div>
                            <div className="web-regs-table-wrap">
                                <table className="web-regs-table web-regs-main">
                                    <thead>
                                        <tr>
                                            <th scope="col">#</th>
                                            {columns.map((c) => (
                                                <th key={c.id} scope="col" className={`${c.removed ? 'is-removed' : ''}${sortDir(c.id) ? ' is-sorted' : ''}`} aria-sort={sortDir(c.id) === 'asc' ? 'ascending' : sortDir(c.id) === 'desc' ? 'descending' : 'none'}>
                                                    <button type="button" className="web-sort-btn" onClick={() => toggleSort(c.id)} title="Sort">
                                                        {c.label}<SortIcon dir={sortDir(c.id)} />
                                                    </button>
                                                </th>
                                            ))}
                                            <th scope="col"><span className="sr-only">Actions</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visible.map((x, i) => (
                                            <tr key={x.key} className={`is-${x.status}`}>
                                                <td className="web-regs-num">{i + 1}</td>
                                                {columns.map((c) => {
                                                    if (c.id === '__status') {
                                                        return <td key={c.id}><span className={`web-status-pill is-${x.status}`}><i aria-hidden="true" />{STATUS[x.status]}</span></td>;
                                                    }
                                                    if (c.id === '__at') return <td key={c.id} className="web-regs-when">{x.reg ? formatIST(x.reg.createdAt) : <span className="web-regs-blank">—</span>}</td>;
                                                    const text = String(c.get(x) ?? '');
                                                    if (!text) return <td key={c.id}><span className="web-regs-blank">—</span></td>;
                                                    if (c.code) return <td key={c.id}><code>{text}</code></td>;
                                                    if (c.usn) return <td key={c.id} className="web-regs-usn">{text}</td>;
                                                    const fileAns = c.q?.type === 'file' ? x.reg?.answers?.[c.q.id] : null;
                                                    if (fileAns?.fileId) {
                                                        const href = `/api/admin/site/processes/${process.id}/files/${fileAns.fileId}`;
                                                        return (
                                                            <td key={c.id} className="web-regs-file">
                                                                <a href={href} target="_blank" rel="noopener noreferrer" title={`Open ${fileAns.name}`}>{fileAns.name}</a>
                                                                <a href={`${href}?download=1`} className="web-regs-file-dl" aria-label={`Download ${fileAns.name}`} title="Download"><IconDownload /></a>
                                                            </td>
                                                        );
                                                    }
                                                    if (c.q?.type === 'url' && /^https?:\/\//i.test(text)) return <td key={c.id}><a href={text} target="_blank" rel="noopener noreferrer">Open link</a></td>;
                                                    return <td key={c.id} title={text.length > 40 ? text : undefined}>{text}</td>;
                                                })}
                                                <td>
                                                    {x.reg && (
                                                        <button type="button" className="evm-icon-btn is-danger" disabled={busyId === x.reg.id} onClick={() => remove(x)} aria-label={`Delete registration ${x.reg.registrationId}`} title="Delete registration"><IconTrash /></button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {!visible.length && (
                                            <tr><td colSpan={columns.length + 2} className="web-regs-none">Nothing matches these filters.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            {filtered.length > shown && (
                                <button type="button" className="dash-btn web-regs-more" onClick={() => setShown((n) => n + PAGE * 5)}>
                                    Show more ({fmt(filtered.length - shown)} left)
                                </button>
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    );
}
