// Attachments of a selection process: flyers, photos and PDFs (a partner
// agreement, a brochure…) that an admin adds and names. They sit on the
// process's cover on the website; clicking one opens the viewer, where a PDF
// of more than one page turns like a book (components/ngi/attachment-viewer.jsx).
//
// PURE — shared by the admin form, the API routes and the website.
//
// Stored on the process (and its draft form) as:
//   attachments: [{
//     id: 'a1b2c3',                       // stable key
//     name: 'Partner Agreement',          // what the admin called it
//     kind: 'pdf' | 'image',
//     pages: [{ src: '/api/catalog/image/<id>', w: 1414, h: 2000 }, …],
//     file: { src: '/api/site/file/<id>', name: 'agreement.pdf', size: 123456 } | null,
//   }]
// The pages are pictures in the catalogue picture store (a PDF's pages are
// drawn in the admin's browser when it is added); `file` is the original PDF
// for "Download", kept when it is small enough to upload.

import { clean, isUploadedImage } from './catalog-schema';

export const FILE_PREFIX = '/api/site/file/';
export const isSiteFile = (src) => typeof src === 'string' && /^\/api\/site\/file\/[a-f0-9]{24}$/.test(src);

export const ATTACHMENT_LIMITS = {
    items: 6,
    name: { min: 2, max: 40 },
    pages: 30,
    // The original PDF is one request, under the host's 4.5 MB body limit.
    fileBytes: 4 * 1024 * 1024,
    // What the admin may pick (a bigger PDF is still shown page by page, just not downloadable).
    pickBytes: 25 * 1024 * 1024,
};

const asArray = (v) => (Array.isArray(v) ? v : []);
const dim = (v) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 && n <= 10000 ? n : 0;
};

/** "Partner_Agreement-2026.pdf" → "Partner Agreement 2026" (a starting name the admin can change). */
export function nameFromFile(fileName = '') {
    const base = String(fileName).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return base.slice(0, ATTACHMENT_LIMITS.name.max);
}

/**
 * Checks the admin's attachments. Error keys: 'attachments' and
 * 'attachments.2.name' / 'attachments.2.pages'. Returns { errors, value }.
 */
export function validateAttachments(raw) {
    const L = ATTACHMENT_LIMITS;
    const errors = {};
    const put = (k, msg) => { if (msg && !errors[k]) errors[k] = msg; };
    const list = asArray(raw);
    if (list.length > L.items) put('attachments', `Please keep it to at most ${L.items} attachments.`);

    const used = new Set();
    const value = list.slice(0, L.items).map((a = {}, i) => {
        const k = (f) => `attachments.${i}.${f}`;
        const name = clean(a?.name);
        if (!name) put(k('name'), 'Please give this attachment a name — students see it on the cover.');
        else if (name.length < L.name.min || name.length > L.name.max) put(k('name'), `The name must be ${L.name.min}–${L.name.max} characters.`);

        const kind = a?.kind === 'pdf' ? 'pdf' : 'image';
        const pages = asArray(a?.pages).map((p) => ({ src: clean(p?.src), w: dim(p?.w), h: dim(p?.h) }));
        if (!pages.length) put(k('pages'), 'This attachment has no pages — please add the file again.');
        else if (pages.length > L.pages) put(k('pages'), `At most ${L.pages} pages per attachment.`);
        else if (pages.some((p) => !isUploadedImage(p.src) || !p.w || !p.h)) put(k('pages'), 'Some pages were not uploaded here — please add the file again.');
        if (kind === 'image' && pages.length > 1) put(k('pages'), 'An image attachment has one picture.');

        let file = null;
        if (a?.file && typeof a.file === 'object') {
            if (!isSiteFile(a.file.src)) put(k('pages'), 'The PDF was not uploaded here — please add the file again.');
            else file = { src: a.file.src, name: clean(a.file.name).slice(0, 160) || `${name || 'document'}.pdf`, size: Math.max(0, Math.round(Number(a.file.size) || 0)) };
        }

        let id = clean(a?.id).replace(/[^a-z0-9]/gi, '').slice(0, 24) || `a${i + 1}`;
        while (used.has(id)) id = `${id}${i + 1}`;
        used.add(id);
        return { id, name, kind, pages: pages.slice(0, L.pages), file: kind === 'pdf' ? file : null };
    });
    return { errors, value };
}

/** Ids of the uploaded pictures (pages) a list of attachments uses. */
export function attachmentImageIds(list) {
    return [...new Set(asArray(list).flatMap((a) => asArray(a?.pages))
        .map((p) => p?.src)
        .filter(isUploadedImage)
        .map((src) => src.slice(src.lastIndexOf('/') + 1)))];
}

/** Ids of the original PDFs a list of attachments keeps for download. */
export function attachmentFileIds(list) {
    return [...new Set(asArray(list).map((a) => a?.file?.src).filter(isSiteFile).map((src) => src.slice(FILE_PREFIX.length)))];
}

/** "PDF · 3 pages" / "Image" */
export const attachmentMeta = (a) => (a.kind === 'pdf' ? `PDF · ${a.pages.length} page${a.pages.length === 1 ? '' : 's'}` : 'Image');
