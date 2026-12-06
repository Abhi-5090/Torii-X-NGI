import { NextResponse } from 'next/server';
import { isAuthenticated } from '../../../../../lib/dashboard-auth';
import { getCatalogCoursesCollection } from '../../../../../lib/mongodb';
import { courseWorkbook } from '../../../../../lib/catalog-sheet';
import { unauthorized } from '../../../../../lib/catalog-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Download the course syllabus template (.xlsx). With ?course=<key> it comes
 * filled with that course's current syllabus — edit it in Excel and import it
 * back. Without, it is blank.
 */
export async function GET(request) {
    if (!isAuthenticated(request)) return unauthorized();
    const key = request.nextUrl.searchParams.get('course');
    try {
        let course = null;
        if (key) {
            const courses = await getCatalogCoursesCollection();
            course = await courses.findOne({ key: String(key) });
            if (!course) return NextResponse.json({ success: false, message: 'Course not found.' }, { status: 404 });
        }
        const buffer = await courseWorkbook(course);
        const name = course ? `${course.key}-syllabus.xlsx` : 'course-syllabus-template.xlsx';
        return new NextResponse(buffer, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${name}"`,
                'Cache-Control': 'no-store',
            },
        });
    } catch (error) {
        console.error('[admin/catalog/template] failed:', error);
        return NextResponse.json({ success: false, message: 'Could not build the template.' }, { status: 500 });
    }
}
