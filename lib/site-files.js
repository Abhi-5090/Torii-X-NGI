// The original PDFs of selection-process attachments (the "Download" behind a
// partner agreement or brochure). SERVER ONLY — reaches the database.
// Their pages live in the catalogue picture store; see lib/attachment-schema.js.

import { getSiteFilesCollection, getSelectionProcessesCollection } from './mongodb';
import { toObjectId } from './catalog-store';
import { FILE_PREFIX } from './attachment-schema';

const ORPHAN_TTL_MS = 24 * 60 * 60 * 1000;

/** "Agreement (final).pdf" → a name safe for a header; keeps it readable. */
export const safeFileName = (name) => String(name || 'document.pdf').replace(/[^\w .()-]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'document.pdf';

/** Keep an uploaded PDF (not attached to anything yet). Returns its `src`. */
export async function storeSiteFile(buf, name) {
    const files = await getSiteFilesCollection();
    const result = await files.insertOne({
        name: safeFileName(name), contentType: 'application/pdf', size: buf.length, data: buf, attached: false, createdAt: new Date(),
    });
    sweepOrphanSiteFiles().catch(() => {});
    return `${FILE_PREFIX}${result.insertedId}`;
}

/** Every id exists? Returns the first missing one, or null. */
export async function findMissingSiteFile(ids) {
    if (!ids.length) return null;
    const oids = ids.map(toObjectId);
    if (oids.some((x) => !x)) return ids[oids.findIndex((x) => !x)];
    const found = await (await getSiteFilesCollection()).find({ _id: { $in: oids } }, { projection: { _id: 1 } }).toArray();
    const have = new Set(found.map((d) => String(d._id)));
    return ids.find((id) => !have.has(id)) || null;
}

/** Mark as used by a saved process (or draft), so the sweep leaves them alone. */
export async function claimSiteFiles(ids) {
    if (!ids.length) return;
    await (await getSiteFilesCollection()).updateMany({ _id: { $in: ids.map(toObjectId).filter(Boolean) } }, { $set: { attached: true } });
}

/** Delete those no process (published or draft) still uses. */
export async function releaseSiteFiles(ids) {
    if (!ids.length) return;
    const [files, processes] = await Promise.all([getSiteFilesCollection(), getSelectionProcessesCollection()]);
    for (const id of ids) {
        const src = `${FILE_PREFIX}${id}`;
        const used = await processes.countDocuments({ $or: [{ 'attachments.file.src': src }, { 'draft.form.attachments.file.src': src }] });
        const oid = toObjectId(id);
        if (!used && oid) await files.deleteOne({ _id: oid });
    }
}

/** Uploads never saved into a process (an abandoned form), after a day. */
export async function sweepOrphanSiteFiles() {
    await (await getSiteFilesCollection()).deleteMany({ attached: false, createdAt: { $lt: new Date(Date.now() - ORPHAN_TTL_MS) } });
}

/** The file to send, or null. */
export async function getSiteFile(id) {
    const oid = toObjectId(id);
    if (!oid) return null;
    return (await getSiteFilesCollection()).findOne({ _id: oid });
}
