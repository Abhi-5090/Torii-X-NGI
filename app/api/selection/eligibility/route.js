import { NextResponse } from 'next/server';
import { getSelectionProcessesCollection, getProcessRegistrationsCollection } from '../../../../lib/mongodb';
import { toObjectId } from '../../../../lib/catalog-store';
import { findCandidate } from '../../../../lib/eligibility-store';
import { registrationState, normalizeUsn, notOpenReply, usnKey } from '../../../../lib/process-form-schema';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Step 1 of an eligibility-based registration: the student types their USN.
// On the list → the details the admin chose to show ("Show to the student"),
// so they can confirm it is them; not on it → a clear "not eligible".

const reply = (body, status = 200) => NextResponse.json(body, { status });

/** The process, if a student may register for it now. */
async function openEligibilityProcess(processId) {
    const _id = toObjectId(String(processId || ''));
    if (!_id) return { error: reply({ success: false, message: 'This registration is not available.' }, 404) };
    const process = await (await getSelectionProcessesCollection()).findOne({ _id, visible: { $ne: false }, unpublished: { $ne: true } });
    if (!process) return { error: reply({ success: false, message: 'This registration is not available.' }, 404) };
    const reg = process.registration;
    const state = registrationState(reg);
    if (state !== 'open') return { error: reply(notOpenReply(reg, state, process.name), 403) };
    return { process };
}

export async function POST(request) {
    let body;
    try { body = await request.json(); } catch { return reply({ success: false, message: 'Invalid request.' }, 400); }
    if (body?.website) return reply({ success: false, message: 'Not found.' }, 404);
    const usn = normalizeUsn(body?.usn);
    try {
        const { process, error } = await openEligibilityProcess(body?.processId);
        if (error) return error;
        const reg = process.registration;
        if (reg.access !== 'eligibility') return reply({ success: true, open: true });
        const label = reg.eligibility?.usnColumn || 'USN';
        if (!usn || usn.length < 4) return reply({ success: false, field: true, message: `Please enter your ${label}.` }, 422);

        const candidate = await findCandidate(reg.eligibility.listId, usn);
        if (!candidate) {
            return reply({ success: false, notEligible: true, message: `${body.usn.toString().trim().toUpperCase()} is not on the eligibility list for ${process.name}. If you think this is a mistake, please contact the placement cell.` }, 404);
        }
        const already = await (await getProcessRegistrationsCollection()).findOne({ uniqueKeys: usnKey(String(process._id), usn) }, { projection: { registrationId: 1 } });
        if (already) return reply({ success: false, duplicate: true, message: `This ${label} is already registered for ${process.name}.` }, 409);

        const e = reg.eligibility;
        const show = [e.usnColumn, ...(e.showColumns || []).filter((c) => c !== e.usnColumn)];
        return reply({
            success: true,
            usn: candidate.data[e.usnColumn] || usn,
            name: e.nameColumn ? candidate.data[e.nameColumn] || '' : '',
            details: show.filter(Boolean).map((c) => ({ label: c, value: candidate.data[c] || '' })),
        });
    } catch (error) {
        console.error('[selection/eligibility] check failed:', error);
        return reply({ success: false, message: 'We could not reach the server. Please try again.' }, 503);
    }
}
