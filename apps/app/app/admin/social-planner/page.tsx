import { timeZoneDayKey } from '@gredice/js/dates';
import { auth } from '../../../lib/auth/auth';
import { getPlannerData } from '../knowledge/data';
import { SocialPlanner } from './SocialPlanner';

export default async function SocialPlannerPage() {
    await auth(['admin']);
    const data = await getPlannerData('social');
    return (
        <SocialPlanner
            {...data}
            today={timeZoneDayKey(new Date(), 'Europe/Zagreb')}
        />
    );
}
