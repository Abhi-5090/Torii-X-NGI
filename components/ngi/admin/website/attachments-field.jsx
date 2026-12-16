'use client';

import { useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ATTACHMENT_LIMITS, nameFromFile, attachmentMeta } from '../../../../lib/attachment-schema';
import { IconPlus, IconX, OrderArrows, moveItem, fieldError } from '../catalog/catalog-fields';

// Admin → Website → Selection Process → "Attachments": flyers, photos and PDFs
// (a partner agreement, a brochure…) shown on the process's cover. Each one is
// named here; students click it on the cover to open the viewer, where a PDF
// of more than one page turns like a book.
//
// A PDF's pages are drawn into pictures right here in the browser (lib/pdf-pages.js)
// and uploaded one by one; the PDF itself is uploaded too (when ≤ 4 MB) so
// students can download it.

const AttachmentViewer = dynamic(() => import('../../attachment-viewer'), { ssr: false });

const L = ATTACHMENT_LIMITS;
const newId = () => Math.random().toString(36).slice(2, 10);
const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

async function postForm(url, fd, onUnauthorized, fallback) {
    let res;
    try { res = await fetch(url, { method: 'POST', body: fd }); } catch { throw new Error('No connection — please check the network and try again.'); }
    if (res.status === 401) { onUnauthorized?.(); throw new Error('Your session has ended. Please sign in again.'); }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) throw new Error(json?.message || fallback);
    return json;
}

async function uploadPage({ blob, w, h }, i, onUnauthorized) {
    const fd = new FormData();
    fd.append('image', blob, `page-${i}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`);
    fd.append('kind', 'page');
    const json = await postForm('/api/admin/catalog/images', fd, onUnauthorized, 'A page could not be uploaded.');
    return { src: json.src, w: json.width || w, h: json.height || h };
}

const isPdf = (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');

const IconDoc = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" />
    </svg>
);
const IconBook = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z" /><path d="M12 6v13.5" />
    </svg>
);

export default function AttachmentsField({ value = [], onChange, errors, onUnauthorized }) {
    const inputRef = useRef(null);
    const [busy, setBusy] = useState(null); // { name, step } while a file is prepared
    const [problem, setProblem] = useState('');
    const [over, setOver] = useState(false);
    const [preview, setPreview] = useState(null); // index
    // The latest list, for adds that finish after other edits.
    const listRef = useRef(value);
    listRef.current = value;

    const room = L.items - value.length;
    const setItem = (i, patch) => onChange(value.map((a, j) => (j === i ? { ...a, ...patch } : a)));

    async function addOne(file) {
        const name = nameFromFile(file.name) || (isPdf(file) ? 'Document' : 'Image');
        if (file.size > L.pickBytes) throw new Error(`“${file.name}” is larger than ${mb(L.pickBytes)}.`);
        let item;
        if (isPdf(file)) {
            const { openPdf } = await import('../../../../lib/pdf-pages');
            setBusy({ name: file.name, step: 'Opening the PDF…' });
            const pdf = await openPdf(file);
            try {
                if (pdf.count > L.pages) throw new Error(`“${file.name}” has ${pdf.count} pages — at most ${L.pages} can be shown. Please split it.`);
                const pages = [];
                for (let i = 1; i <= pdf.count; i += 1) {
                    setBusy({ name: file.name, step: `Preparing page ${i} of ${pdf.count}…`, done: (i - 1) / pdf.count });
                    // eslint-disable-next-line no-await-in-loop
                    pages.push(await uploadPage(await pdf.render(i), i, onUnauthorized));
                }
                let stored = null;
                if (file.size <= L.fileBytes) {
                    setBusy({ name: file.name, step: 'Saving the PDF for download…', done: 1 });
                    const fd = new FormData();
                    fd.append('file', file, file.name);
                    const json = await postForm('/api/admin/site/files', fd, onUnauthorized, 'The PDF could not be saved for download.');
                    stored = { src: json.src, name: json.name || file.name, size: json.size || file.size };
                }
                item = { id: newId(), name, kind: 'pdf', pages, file: stored };
            } finally {
                pdf.close();
            }
        } else if (/^image\//.test(file.type)) {
            const { prepareImage } = await import('../../../../lib/pdf-pages');
            setBusy({ name: file.name, step: 'Uploading the picture…', done: 0.5 });
            const page = await uploadPage(await prepareImage(file), 1, onUnauthorized);
            item = { id: newId(), name, kind: 'image', pages: [page], file: null };
        } else {
            throw new Error(`“${file.name}” is not a PDF or a picture.`);
        }
        onChange([...listRef.current, item]);
    }

    async function add(files) {
        const list = [...files];
        if (!list.length || busy) return;
        setProblem('');
        const take = list.slice(0, Math.max(0, L.items - listRef.current.length));
        if (take.length < list.length) setProblem(`At most ${L.items} attachments — ${list.length - take.length} file${list.length - take.length === 1 ? ' was' : 's were'} not added.`);
        for (const file of take) {
            try {
                // eslint-disable-next-line no-await-in-loop
                await addOne(file);
            } catch (e) {
                setProblem(e.message || 'That file could not be added.');
                break;
            }
        }
        setBusy(null);
    }

    const shown = value.map((a) => ({ ...a, pages: a.pages || [] }));

    return (
        <div className="web-att" id="wp-attachments">
            {value.length > 0 && (
                <ul className="web-att-list">
                    {shown.map((a, i) => (
                        <li key={a.id} className="web-att-row">
                            <OrderArrows index={i} count={value.length} label={a.name || `attachment ${i + 1}`} onMove={(d) => onChange(moveItem(value, i, d))} />
                            <button type="button" className="web-att-thumb" onClick={() => setPreview(i)} title="Preview" aria-label={`Preview ${a.name || `attachment ${i + 1}`}`}>
                                {a.pages[0]?.src && <img src={a.pages[0].src} alt="" />}
                                {a.kind === 'pdf' && a.pages.length > 1 && <b>{a.pages.length}</b>}
                            </button>
                            <div className="web-att-info">
                                <input
                                    id={`wa-name-${i}`}
                                    aria-label={`Name of attachment ${i + 1}`}
                                    type="text"
                                    maxLength={L.name.max}
                                    placeholder="Name on the cover, e.g. Partner Agreement"
                                    value={a.name}
                                    onChange={(e) => setItem(i, { name: e.target.value })}
                                />
                                <span className="web-att-meta">
                                    {a.kind === 'pdf' ? <IconDoc /> : null}
                                    {attachmentMeta(a)}
                                    {a.kind === 'pdf' && a.pages.length > 1 && <span className="web-att-book"><IconBook /> turns like a book</span>}
                                    {a.kind === 'pdf' && !a.file && <span className="web-att-nodl">· view only (no download)</span>}
                                </span>
                                {fieldError(errors, `attachments.${i}.name`)}
                                {fieldError(errors, `attachments.${i}.pages`)}
                            </div>
                            <button type="button" className="ann-link-btn web-att-preview" onClick={() => setPreview(i)}>Preview</button>
                            <button type="button" className="evm-icon-btn is-danger" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${a.name || `attachment ${i + 1}`}`} title="Remove"><IconX /></button>
                        </li>
                    ))}
                </ul>
            )}

            {busy ? (
                <div className="web-att-busy" role="status" aria-live="polite">
                    <span className="web-att-spin" aria-hidden="true" />
                    <span className="web-att-busy-text"><strong>{busy.name}</strong><small>{busy.step}</small></span>
                    <span className="web-att-bar" aria-hidden="true"><i style={{ transform: `scaleX(${busy.done || 0.04})` }} /></span>
                </div>
            ) : room > 0 ? (
                <div
                    className={`web-att-drop${over ? ' is-over' : ''}`}
                    role="button"
                    tabIndex={0}
                    id="wp-att-add"
                    onClick={() => inputRef.current?.click()}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
                    onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                    onDragLeave={() => setOver(false)}
                    onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
                >
                    <span className="web-att-drop-icon"><IconPlus /></span>
                    <span>
                        <strong>Add a flyer, photo or PDF</strong>
                        <small>Click or drop · PDF, PNG, JPG or WEBP · {room} of {L.items} left · a PDF can have up to {L.pages} pages</small>
                    </span>
                    <input
                        ref={inputRef}
                        type="file"
                        hidden
                        multiple
                        accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
                        onChange={(e) => { add(e.target.files); e.target.value = ''; }}
                    />
                </div>
            ) : (
                <p className="web-att-full">That’s the most ({L.items}). Remove one to add another.</p>
            )}
            {problem && <p className="ann-error" role="alert">{problem}</p>}
            {fieldError(errors, 'attachments')}

            {preview !== null && shown[preview] && (
                <AttachmentViewer
                    processName="Preview"
                    attachments={shown}
                    start={preview}
                    onClose={() => setPreview(null)}
                />
            )}
        </div>
    );
}
