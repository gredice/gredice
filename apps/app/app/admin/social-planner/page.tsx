import { createHash } from 'node:crypto';
import { timeZoneDayKey } from '@gredice/js/dates';
import { notFound } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { getPlannerData, plannerViewData } from '../knowledge/data';
import { scopePlanner } from '../projects/boardModel';
import { SocialPlanner } from './SocialPlanner';

export default async function SocialPlannerPage({
    searchParams,
}: {
    searchParams: Promise<{ section?: string | string[] }>;
}) {
    const { userId } = await auth(['admin']);
    const [data, params] = await Promise.all([
        getPlannerData('social'),
        searchParams,
    ]);
    const scoped = scopePlanner(data, params.section);
    if (!scoped) notFound();
    const plannerViews =
        params.section !== undefined
            ? await plannerViewData(
                  { userId, admin: true },
                  scoped.sections[0],
                  'social',
              )
            : undefined;
    return (
        <SocialPlanner
            plannerViews={plannerViews}
            key={JSON.stringify(params.section)}
            {...scoped}
            scoped={params.section !== undefined}
            preferenceScope={createHash('sha256')
                .update(JSON.stringify([userId, params.section]))
                .digest('hex')}
            today={timeZoneDayKey(new Date(), 'Europe/Zagreb')}
        />
    );
}
