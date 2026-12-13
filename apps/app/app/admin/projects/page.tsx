import { createHash } from 'node:crypto';
import { timeZoneDayKey } from '@gredice/js/dates';
import { notFound } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { getPlannerData, plannerViewData } from '../knowledge/data';
import { scopePlanner } from './boardModel';
import { Projects } from './Projects';

export default async function ProjectsPage({
    searchParams,
}: {
    searchParams: Promise<{
        category?: string | string[];
        status?: string | string[];
        section?: string | string[];
    }>;
}) {
    const { userId } = await auth(['admin']);
    const [data, params] = await Promise.all([
        getPlannerData('project'),
        searchParams,
    ]);
    const scoped = scopePlanner(data, params.section);
    if (!scoped) notFound();
    const plannerViews =
        params.section !== undefined
            ? await plannerViewData(
                  { userId, admin: true },
                  scoped.sections[0],
                  'project',
              )
            : undefined;
    const category = typeof params.category === 'string' ? params.category : '';
    const status = typeof params.status === 'string' ? params.status : '';
    return (
        <Projects
            plannerViews={plannerViews}
            key={JSON.stringify([category, status, params.section])}
            items={scoped.items}
            sections={scoped.sections}
            scoped={params.section !== undefined}
            preferenceScope={createHash('sha256')
                .update(JSON.stringify([userId, params.section]))
                .digest('hex')}
            today={timeZoneDayKey(new Date(), 'Europe/Zagreb')}
            category={category}
            status={status}
        />
    );
}
