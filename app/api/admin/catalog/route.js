import { isAuthenticated } from '../../../../lib/dashboard-auth';
import { getCatalogProgramsCollection, getCatalogCoursesCollection } from '../../../../lib/mongodb';
import { REGISTRATION_PROGRAMS } from '../../../../lib/registration-schema';
import { seedBuiltInCatalog, toAdminProgram, toAdminCourse } from '../../../../lib/catalog-store';
import { json, unauthorized } from '../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Everything the Programs & Courses admin needs in one call: every programme
 * and course (hidden ones too) in order, plus the registration intakes a
 * programme can be linked to. Copies any built-in record not yet in the
 * database first, so the whole catalogue is editable.
 */
export async function GET(request) {
    if (!isAuthenticated(request)) return unauthorized();
    try {
        await seedBuiltInCatalog();
        const [programs, courses] = await Promise.all([
            getCatalogProgramsCollection().then((c) => c.find({}).sort({ order: 1, createdAt: 1 }).toArray()),
            getCatalogCoursesCollection().then((c) => c.find({}).sort({ order: 1, createdAt: 1 }).toArray()),
        ]);
        return json({
            success: true,
            programs: programs.map(toAdminProgram),
            courses: courses.map(toAdminCourse),
            intakes: REGISTRATION_PROGRAMS.map((p) => ({ key: p.key, name: p.programName, code: p.code, yearLabel: p.yearLabel })),
        });
    } catch (error) {
        console.error('[admin/catalog] list failed:', error);
        return json({ success: false, message: 'Could not load programs and courses.' }, 500);
    }
}
