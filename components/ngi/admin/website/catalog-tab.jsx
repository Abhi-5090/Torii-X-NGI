'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../admin-context';
import { IconAlert } from '../../dashboard/dashboard-icons';
import ProgramsManager from '../catalog/programs-manager';
import CoursesManager from '../catalog/courses-manager';

// Admin → Website → Programs We Offer / Courses We Offer. These were one page
// (/admin/catalog) with its own Programs | Courses switch until 2026-12-01;
// they are now two tabs of Website, in page order. Both managers read the
// same catalogue (programmes list their courses by key), so each tab loads the
// whole of it — a course added in one is pickable in the other at once.
export default function CatalogTab({ kind }) {
    const { unauthorized } = useAdmin();
    const [data, setData] = useState(null);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/catalog', { cache: 'no-store' });
            if (res.status === 401) { unauthorized(); return; }
            const json = await res.json();
            if (!json.success) throw new Error(json.message || 'Could not load programs and courses.');
            setData({ programs: json.programs, courses: json.courses, intakes: json.intakes });
            setError('');
        } catch (e) {
            setError(e.message || 'Could not load programs and courses. Please check your connection.');
        }
    }, [unauthorized]);

    useEffect(() => { load(); }, [load]);

    if (error) {
        return (
            <div className="ann-form-banner error cat-load-error" role="status">
                <IconAlert /><span>{error}</span>
            </div>
        );
    }
    if (!data) {
        return <div className="ann-mgr-panel is-page"><div className="ann-mgr-body"><div className="ann-history-empty">Loading {kind === 'programs' ? 'programs' : 'courses'}…</div></div></div>;
    }
    return kind === 'programs'
        ? <ProgramsManager programs={data.programs} courses={data.courses} intakes={data.intakes} onChanged={load} />
        : <CoursesManager courses={data.courses} programs={data.programs} onChanged={load} />;
}
