import 'server-only';

import { getPublishedAdviceGuides } from '@gredice/storage';
import { cache } from 'react';
import { getPlantSortsData } from './getPlantSortsData';
import { getPlantsData } from './getPlantsData';
import { buildRegionalCalendar } from './regionalCalendar';
import { regionalCalendarReviews } from './regionalCalendarReviews';

export const getRegionalCalendarData = cache(async () => {
    const [plants, sorts] = await Promise.all([
        getPlantsData(),
        getPlantSortsData(),
    ]);
    const today = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Zagreb',
    }).format(new Date());
    return buildRegionalCalendar(plants, sorts, regionalCalendarReviews, today);
});

export const getRegionalCalendarRelatedGuides = cache(async () => {
    const guides = await getPublishedAdviceGuides();
    return guides.filter(
        (guide) => guide.topic === 'season' || guide.topic === 'plans',
    );
});
