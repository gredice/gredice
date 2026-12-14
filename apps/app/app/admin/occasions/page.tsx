import {
    getAdventGiftSurveyReplies,
    getAdventPhysicalGifts,
} from '@gredice/storage';
import { advent2026CalendarId } from '@gredice/storage/adventPhysicalGiftSurveyContract';
import { auth } from '../../../lib/auth/auth';
import { AdventPhysicalGiftsCard } from './AdventPhysicalGiftsCard';
import { getAdventTopUsers } from './actions';
import { OccasionsClient } from './OccasionsClient';

export default async function OccasionsPage() {
    await auth(['admin']);
    const [topAdventUsers2025, gifts, replies] = await Promise.all([
        getAdventTopUsers(2025),
        getAdventPhysicalGifts(advent2026CalendarId),
        getAdventGiftSurveyReplies(),
    ]);

    return (
        <OccasionsClient topAdventUsers2025={topAdventUsers2025}>
            <AdventPhysicalGiftsCard replies={replies} gifts={gifts} />
        </OccasionsClient>
    );
}
