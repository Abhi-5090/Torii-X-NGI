import { isAuthenticated } from '../../../../lib/dashboard-auth';
import { getAdminSiteContent } from '../../../../lib/site-store';
import { json, unauthorized } from '../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Everything Admin → Website edits: hidden sections, the hero and every selection process. */
export async function GET(request) {
    if (!isAuthenticated(request)) return unauthorized();
    try {
        return json({ success: true, ...(await getAdminSiteContent()) });
    } catch (error) {
        console.error('[admin/site] read failed:', error);
        return json({ success: false, message: 'Could not load the website settings. Please try again.' }, 503);
    }
}
