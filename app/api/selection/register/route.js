import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSelectionProcessesCollection, getProcessRegistrationsCollection } from '../../../../lib/mongodb';
import { toObjectId } from '../../../../lib/catalog-store';
import { registrationState, validateAnswers, uniqueValueOf, notOpenReply, usnKey } from '../../../../lib/process-form-schema';
import { findCandidate } from '../../../../lib/eligibility-store';
import { verifyFiles, attachFiles } from '../../../../lib/registration-files';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// A student registering for a selection process (the form an admin built in
// Admin → Website → Selection Process). The form is read from the database
// here — never trusted from the browser — so a field marked required, or a
// process switched off or closed a second ago, is enforced on the server.

const reply = (body, status = 200) => NextResponse.json(body, { status });

// No 0/O/1/I: the ID is read aloud and typed from a screenshot.
const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newRegistrationId() {
    const bytes = crypto.randomBytes(6);
    let s = '';
    for (const b of bytes) s += ID_ALPHABET[b % ID_ALPHABET.length];
    return `SP-${s}`;
}

export async function POST(request) {
    let body;
    try { body = await request.json(); } catch { return reply({ success: false, message: 'Invalid request.' }, 400); }

    // Honeypot: a field people never see. Bots that fill every input get a
    // success-shaped answer and nothing is stored.
    if (body?.website) return reply({ success: true, registrationId: 'SP-RECEIVED' });

    const _id = toObjectId(String(body?.processId || ''));
    if (!_id) return reply({ success: false, message: 'This registration is not available.' }, 404);

    let process;
    try {
        process = await (await getSelectionProcessesCollection()).findOne({ _id, visible: { $ne: false }, unpublished: { $ne: true } });
    } catch (error) {
        console.error('[selection/register] read failed:', error);
        return reply({ success: false, message: 'We could not reach the server. Please try again.' }, 503);
    }
    if (!process) return reply({ success: false, message: 'This registration is not available.' }, 404);

    const reg = process.registration;
    const state = registrationState(reg);
    if (state !== 'open') return reply(notOpenReply(reg, state, process.name), 403);

    const { ok, errors, value } = validateAnswers(reg.fields, body?.answers);
    if (!ok) return reply({ success: false, message: 'Please correct the highlighted fields.', errors }, 422);

    const processId = String(process._id);

    // Uploaded files must be this process's, for that question, and unused.
    try {
        const files = await verifyFiles(processId, reg.fields, value);
        if (files.errors) return reply({ success: false, message: 'Please upload the highlighted file again.', errors: files.errors }, 422);
    } catch (error) {
        console.error('[selection/register] file check failed:', error);
        return reply({ success: false, message: 'We could not reach the server. Please try again.' }, 503);
    }

    const uniqueFields = reg.fields.filter((f) => f.unique && value[f.id] !== undefined && value[f.id] !== '');
    const uniqueKeys = uniqueFields.map((f) => `${processId}|${f.id}|${uniqueValueOf(f, value[f.id])}`);

    // Eligibility-based: the USN must be on the list; the candidate's row is
    // stored with the registration (what the list said at that moment).
    let eligible = null;
    if (reg.access === 'eligibility') {
        const e = reg.eligibility;
        const label = e?.usnColumn || 'USN';
        let candidate;
        try {
            candidate = await findCandidate(e?.listId, body?.usn);
        } catch (error) {
            console.error('[selection/register] eligibility read failed:', error);
            return reply({ success: false, message: 'We could not reach the server. Please try again.' }, 503);
        }
        if (!candidate) return reply({ success: false, notEligible: true, message: `This ${label} is not on the eligibility list for ${process.name}.` }, 404);
        eligible = {
            usn: candidate.usn,
            listId: String(e.listId),
            candidate: candidate.data,
            name: e.nameColumn ? candidate.data[e.nameColumn] || '' : '',
            branch: e.branchColumn ? candidate.data[e.branchColumn] || '' : '',
        };
        uniqueKeys.unshift(usnKey(processId, candidate.usn));
    }

    const collection = await getProcessRegistrationsCollection();
    const now = new Date();
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const registrationId = newRegistrationId();
        try {
            await collection.insertOne({
                registrationId,
                processId,
                processKey: process.key,
                processName: process.name,
                answers: value,
                ...(eligible || {}),
                ...(uniqueKeys.length ? { uniqueKeys } : {}),
                createdAt: now,
            });
            await attachFiles(reg.fields, value, registrationId).catch((error) => console.error('[selection/register] attach failed:', error));
            // The WhatsApp invite is sent only here — after a registration is
            // saved — never in the public process data, so only registered
            // (and, for an eligibility drive, eligible) students receive it.
            const wa = reg.whatsapp?.link ? { link: reg.whatsapp.link, kind: reg.whatsapp.kind || 'group', note: reg.whatsapp.note || '' } : null;
            return reply({ success: true, registrationId, message: reg.successMessage || '', whatsapp: wa }, 201);
        } catch (error) {
            if (error?.code !== 11000) {
                console.error('[selection/register] save failed:', error);
                return reply({ success: false, message: 'We could not save your registration. Please try again.' }, 503);
            }
            // Which unique index? An ID collision → try a fresh ID; a repeated
            // roll number / email → tell the student which field.
            if (String(error?.message || '').includes('uniq_registrationId')) continue;
            if (eligible) {
                const sameUsn = await collection.findOne({ uniqueKeys: uniqueKeys[0] }, { projection: { _id: 1 } });
                if (sameUsn) return reply({ success: false, duplicate: true, message: `This ${reg.eligibility.usnColumn || 'USN'} is already registered for ${process.name}.` }, 409);
            }
            const existing = await collection.findOne({ uniqueKeys: { $in: uniqueKeys } }, { projection: { uniqueKeys: 1 } });
            const taken = uniqueFields.filter((f, i) => existing?.uniqueKeys?.includes(uniqueKeys[i]));
            const fieldErrors = Object.fromEntries((taken.length ? taken : uniqueFields).map((f) => [f.id, `This ${f.label.toLowerCase()} is already registered for ${process.name}.`]));
            return reply({ success: false, duplicate: true, message: 'You have already registered for this process.', errors: fieldErrors }, 409);
        }
    }
    return reply({ success: false, message: 'We could not generate a registration ID. Please try again.' }, 503);
}
