import NgiMain from '../components/ngi';
import { getSiteCatalog } from '../lib/catalog-store';
import { getSiteContent } from '../lib/site-store';

// The programme & course catalogue (Admin → Programs & Courses) and the
// website content (Admin → Website: hidden sections, Who We Are, selection
// processes) are read here, on the server, so they arrive in the first HTML
// (no flash of old content, still indexed) rather than being fetched after load.
//
// Regenerated at most once a minute; an admin save in either module also
// revalidates '/' straight away. If the database is unreachable, both readers
// fall back to the content written in code, so a build or a request never
// fails over it.
export const revalidate = 60;

export default async function HomePage() {
  const [catalog, site] = await Promise.all([getSiteCatalog(), getSiteContent()]);
  return <NgiMain catalog={catalog} site={site} />;
}
