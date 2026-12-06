import WebsitePage from '../../../components/ngi/admin/website/website-page';

export const metadata = { title: 'Website' };

// ?tab=hero|programs|courses|processes|events|team opens that tab directly —
// also where the retired /admin/events, /admin/team and /admin/catalog
// addresses now redirect (next.config.js).
export default function Page({ searchParams }) {
    return <WebsitePage initialTab={searchParams?.tab} />;
}
