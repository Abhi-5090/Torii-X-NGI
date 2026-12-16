'use client';

// Draws the pages of a PDF as pictures, in the ADMIN's browser, when an admin
// adds a PDF attachment to a selection process. The website then shows those
// pictures (the book viewer), so students never run a PDF reader.
//
// pdfjs is loaded only here, on demand, with eval turned off (no font
// programs compiled from the file — CVE-2024-4367).

const LONG_SIDE = 2000; // px — the server keeps at most 2000 × 2000
const JPEG_QUALITY = 0.88;

let loading = null;
function loadPdfjs() {
    if (!loading) {
        loading = import('pdfjs-dist/build/pdf').then((pdfjs) => {
            pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.js', import.meta.url).toString();
            return pdfjs;
        }).catch((e) => { loading = null; throw e; });
    }
    return loading;
}

const toBlob = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', JPEG_QUALITY));

/**
 * Opens a PDF (File / Blob) and returns { count, render(i) } where render(i)
 * (1-based) resolves to { blob, w, h } — page i on white, its longest side
 * LONG_SIDE px. Call close() when done.
 */
export async function openPdf(file) {
    const pdfjs = await loadPdfjs();
    const data = new Uint8Array(await file.arrayBuffer());
    let doc;
    try {
        doc = await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: false }).promise;
    } catch (e) {
        if (e?.name === 'PasswordException') throw new Error('That PDF is password-protected. Please add a copy without a password.');
        throw new Error('Could not read that PDF. Please try a different file.');
    }
    return {
        count: doc.numPages,
        async render(i) {
            const page = await doc.getPage(i);
            const base = page.getViewport({ scale: 1 });
            const scale = LONG_SIDE / Math.max(base.width, base.height);
            const vp = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            page.cleanup();
            const blob = await toBlob(canvas);
            const out = { blob, w: canvas.width, h: canvas.height };
            canvas.width = 0; canvas.height = 0;
            return out;
        },
        close() { doc.destroy(); },
    };
}

/** An image file → { blob, w, h } no larger than LONG_SIDE (keeps transparency as WEBP). */
export async function prepareImage(file) {
    let bitmap;
    try { bitmap = await createImageBitmap(file); } catch { throw new Error('Could not read that picture. Please try a different file.'); }
    const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/webp', 0.9));
    return { blob, w: canvas.width, h: canvas.height };
}
