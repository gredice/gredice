import { createHash } from 'node:crypto';
import { timeZoneDayKey } from '@gredice/js/dates';
import { notFound } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { getPlannerData } from '../knowledge/data';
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
    return (
        <SocialPlanner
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
