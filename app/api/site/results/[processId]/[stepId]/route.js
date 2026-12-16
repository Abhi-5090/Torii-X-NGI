import { NextResponse } from 'next/server';
import { getSelectionProcessesCollection } from '../../../../../../lib/mongodb';
import { toObjectId } from '../../../../../../lib/catalog-store';
import { readResults } from '../../../../../../lib/eligibility-store';

// Public — a stage's announced results (the shortlist the admin uploaded in
// Admin → Website → Selection Process → stage → Results). Only a published,
// visible process, and only the columns the admin chose to show.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const reply = (body, status = 200, cache = 'no-store') => NextResponse.json(body, { status, headers: { 'Cache-Control': cache } });
const none = () => reply({ success: false, message: 'These results are not available any more.' }, 404);

export async function GET(request, { params }) {
    const _id = toObjectId(params.processId);
    if (!_id) return none();
    try {
        const process = await (await getSelectionProcessesCollection()).findOne(
            { _id, visible: { $ne: false }, unpublished: { $ne: true } },
            { projection: { name: 1, steps: 1 } }
        );
        const step = process?.steps?.find((s) => s.id === params.stepId);
        if (!step?.results?.listId) return none();
        const data = await readResults(step.results);
        if (!data) return none();
        return reply({
            success: true,
            process: process.name,
            stage: { title: step.title, kicker: step.kicker || '' },
            note: step.results.note || '',
            announcedAt: step.results.announcedAt || null,
            columns: data.columns,
            rows: data.rows,
        // A short shared cache: a busy results day stays quick, and a corrected sheet shows within a minute.
        }, 200, 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
    } catch (error) {
        console.error('[site/results] failed:', error);
        return reply({ success: false, message: 'Could not load the results. Please try again.' }, 503);
    }
}
