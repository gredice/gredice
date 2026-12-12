import { timeZoneDayKey } from '@gredice/js/dates';
import { auth } from '../../../lib/auth/auth';
import { getPlannerData } from '../knowledge/data';
import { Projects } from './Projects';

export default async function ProjectsPage({
    searchParams,
}: {
    searchParams: Promise<{
        category?: string | string[];
        status?: string | string[];
    }>;
}) {
    await auth(['admin']);
    const [{ items, sections }, params] = await Promise.all([
        getPlannerData('project'),
        searchParams,
    ]);
    const category = typeof params.category === 'string' ? params.category : '';
    const status = typeof params.status === 'string' ? params.status : '';
    return (
        <Projects
            key={JSON.stringify([category, status])}
            items={items}
            sections={sections}
            today={timeZoneDayKey(new Date(), 'Europe/Zagreb')}
            category={category}
            status={status}
        />
    );
}
