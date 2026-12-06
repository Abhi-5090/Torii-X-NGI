// Shared plumbing for the Admin → Website API routes. SERVER ONLY.
import { revalidatePath } from 'next/cache';

/** Call after any Website write: the home page is regenerated on the next request. */
export function siteChanged() {
    try { revalidatePath('/'); } catch { /* outside a request (scripts) */ }
}
