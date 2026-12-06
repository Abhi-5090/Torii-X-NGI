// Files students upload with a selection-process registration ("File upload"
// questions: resume, ID card…). Server only.
//
// Flow: the student picks a file → POST /api/selection/upload stores it
// (attached: false) and returns { fileId, name, size } → that object is the
// answer → POST /api/selection/register checks every fileId belongs to this
// process and question, then attaches them to the registration. Files never
// attached (the student closed the form) are deleted after a day.

import { ObjectId } from 'mongodb';
import { getRegistrationFilesCollection } from './mongodb';
import { fileKindOf } from './process-form-schema';

const UNATTACHED_TTL_MS = 24 * 60 * 60 * 1000;

/** The real type of a file from its first bytes — a renamed .exe is not a PDF. */
export function sniffType(buf) {
    if (!buf || buf.length < 8) return null;
    const hex = buf.subarray(0, 8).toString('hex');
    if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
    if (hex.startsWith('89504e47')) return { ext: 'png', mime: 'image/png' };
    if (hex.startsWith('ffd8ff')) return { ext: 'jpg', mime: 'image/jpeg' };
    if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
    if (hex.startsWith('d0cf11e0a1b11ae1')) return { ext: 'doc', mime: 'application/msword' };
    // .docx is a zip with word/ inside.
    if (hex.startsWith('504b0304') && buf.includes(Buffer.from('word/'))) {
        return { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    }
    return null;
}

/** Checks a file against a question's rules. Returns { type } or { error }. */
export function checkFile(field, buf, size) {
    const kind = fileKindOf(field.accept);
    const maxMB = field.maxMB || 2;
    if (size > maxMB * 1024 * 1024) return { error: `That file is larger than ${maxMB} MB. Please compress it and try again.` };
    const type = sniffType(buf);
    const allowed = kind.ext.filter((e) => e !== 'jpeg').map((e) => e.toUpperCase()).join(', ');
    if (!type || !kind.ext.includes(type.ext)) return { error: `Please upload a ${allowed} file.` };
    return { type };
}

/** "Rahul Resume (final).pdf" → safe for a header and a download name. */
export const safeName = (name, ext) => {
    const base = String(name || 'file').replace(/\.[^.]+$/, '').replace(/[^\w\- ().]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'file';
    return `${base}.${ext}`;
};

export async function storeFile({ processId, fieldId, name, type, data }) {
    const files = await getRegistrationFilesCollection();
    const doc = {
        processId, fieldId, name: safeName(name, type.ext), contentType: type.mime, size: data.length, data,
        registrationId: null, attached: false, createdAt: new Date(),
    };
    const { insertedId } = await files.insertOne(doc);
    sweepUnattachedFiles().catch(() => {});
    return { fileId: String(insertedId), name: doc.name, size: doc.size };
}

const oid = (id) => (/^[a-f0-9]{24}$/.test(String(id)) ? new ObjectId(String(id)) : null);

/**
 * The file answers of a registration → { ok } or { errors: { fieldId: msg } }.
 * Each must exist, be for this process and question, and not be used yet.
 */
export async function verifyFiles(processId, fields, answers) {
    const wanted = fields.filter((f) => f.type === 'file' && answers[f.id]);
    if (!wanted.length) return { ok: true };
    const ids = wanted.map((f) => oid(answers[f.id].fileId)).filter(Boolean);
    const found = await (await getRegistrationFilesCollection())
        .find({ _id: { $in: ids } }, { projection: { processId: 1, fieldId: 1, attached: 1, name: 1, size: 1 } })
        .toArray();
    const byId = new Map(found.map((d) => [String(d._id), d]));
    const errors = {};
    for (const f of wanted) {
        const d = byId.get(answers[f.id].fileId);
        if (!d || d.processId !== processId || d.fieldId !== f.id || d.attached) errors[f.id] = 'This file has expired. Please upload it again.';
        else answers[f.id] = { fileId: String(d._id), name: d.name, size: d.size }; // the stored name and size, not the browser's
    }
    return Object.keys(errors).length ? { errors } : { ok: true };
}

export async function attachFiles(fields, answers, registrationId) {
    const ids = fields.filter((f) => f.type === 'file' && answers[f.id]).map((f) => oid(answers[f.id].fileId)).filter(Boolean);
    if (!ids.length) return;
    await (await getRegistrationFilesCollection()).updateMany({ _id: { $in: ids } }, { $set: { attached: true, registrationId } });
}

export async function getFile(processId, fileId) {
    const _id = oid(fileId);
    if (!_id) return null;
    return (await getRegistrationFilesCollection()).findOne({ _id, processId });
}

/** When a registration is deleted. */
export async function deleteRegistrationFiles(registrationId) {
    if (!registrationId) return;
    await (await getRegistrationFilesCollection()).deleteMany({ registrationId });
}

/** When a process is deleted. */
export async function deleteProcessFiles(processId) {
    await (await getRegistrationFilesCollection()).deleteMany({ processId });
}

export async function sweepUnattachedFiles() {
    await (await getRegistrationFilesCollection()).deleteMany({ attached: false, createdAt: { $lt: new Date(Date.now() - UNATTACHED_TTL_MS) } });
}
