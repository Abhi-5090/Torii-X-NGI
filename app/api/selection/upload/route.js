import { NextResponse } from 'next/server';
import { getSelectionProcessesCollection } from '../../../../lib/mongodb';
import { toObjectId } from '../../../../lib/catalog-store';
import { registrationState, notOpenReply } from '../../../../lib/process-form-schema';
import { checkFile, storeFile } from '../../../../lib/registration-files';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// A student's file for a "File upload" question (resume…), sent the moment
// they pick it. multipart/form-data: processId, fieldId, file. Only accepted
// while the process is open and for a question that asks for a file; the
// rules (type, size) are the admin's, read from the database.

const reply = (body, status = 200) => NextResponse.json(body, { status });
// Under the host's 4.5 MB request limit; each question also has its own limit.
const HARD_MAX = 4 * 1024 * 1024;

export async function POST(request) {
    let form;
    try { form = await request.formData(); } catch { return reply({ success: false, message: 'Invalid upload.' }, 400); }
    if (form.get('website')) return reply({ success: false, message: 'Not found.' }, 404);
    const _id = toObjectId(String(form.get('processId') || ''));
    const fieldId = String(form.get('fieldId') || '');
    const file = form.get('file');
    if (!_id) return reply({ success: false, message: 'This registration is not available.' }, 404);
    if (!file || typeof file === 'string' || !file.size) return reply({ success: false, message: 'Please choose a file.' }, 422);
    if (file.size > HARD_MAX) return reply({ success: false, message: 'That file is larger than 4 MB. Please compress it and try again.' }, 413);

    try {
        const process = await (await getSelectionProcessesCollection()).findOne(
            { _id, visible: { $ne: false }, unpublished: { $ne: true } },
            { projection: { registration: 1, name: 1 } }
        );
        if (!process) return reply({ success: false, message: 'This registration is not available.' }, 404);
        const state = registrationState(process.registration);
        if (state !== 'open') return reply(notOpenReply(process.registration, state, process.name), 403);
        const field = (process.registration.fields || []).find((f) => f.id === fieldId && f.type === 'file');
        if (!field) return reply({ success: false, message: 'This question does not take a file.' }, 422);

        const data = Buffer.from(await file.arrayBuffer());
        const { type, error } = checkFile(field, data, data.length);
        if (error) return reply({ success: false, message: error }, 422);
        const stored = await storeFile({ processId: String(_id), fieldId, name: file.name, type, data });
        return reply({ success: true, ...stored }, 201);
    } catch (error) {
        console.error('[selection/upload] failed:', error);
        return reply({ success: false, message: 'We could not upload that file. Please try again.' }, 503);
    }
}
