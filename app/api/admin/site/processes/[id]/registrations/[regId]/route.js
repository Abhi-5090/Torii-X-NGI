import { isAuthenticated } from '../../../../../../../../lib/dashboard-auth';
import { getProcessRegistrationsCollection } from '../../../../../../../../lib/mongodb';
import { toObjectId } from '../../../../../../../../lib/catalog-store';
import { deleteRegistrationFiles } from '../../../../../../../../lib/registration-files';
import { json, unauthorized } from '../../../../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Delete one registration (a test entry, a duplicate the student asked to remove…). */
export async function DELETE(request, { params }) {
    if (!isAuthenticated(request)) return unauthorized();
    const _id = toObjectId(params.regId);
    if (!_id) return json({ success: false, message: 'That registration no longer exists.' }, 404);
    try {
        const removed = await (await getProcessRegistrationsCollection()).findOneAndDelete({ _id, processId: params.id }, { projection: { registrationId: 1 } });
        if (!removed) return json({ success: false, message: 'That registration no longer exists.' }, 404);
        await deleteRegistrationFiles(removed.registrationId); // their resume etc. go with it
        return json({ success: true });
    } catch (error) {
        console.error('[admin/site/processes/:id/registrations/:regId] delete failed:', error);
        return json({ success: false, message: 'Could not delete the registration.' }, 503);
    }
}
