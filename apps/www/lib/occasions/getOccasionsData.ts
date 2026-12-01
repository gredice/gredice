import type { OccasionData } from '@gredice/directory-types';
import { slugify } from '@gredice/js/slug';
import { cache } from 'react';
import { getDirectoryEntitiesData } from '../server/getDirectoryEntitiesData';
import {
    advent2026LegalNotice,
    advent2026OccasionSlug,
} from './advent2026LegalNotice';

type PublicOccasion = {
    id: number | string;
    information: Omit<OccasionData['information'], 'rulesChangedDate'> & {
        rulesChangedDate?: string;
    };
    updatedAt?: string;
    privacyNotice?: string;
};

export const getOccasionsData = cache(async (): Promise<PublicOccasion[]> => {
    const occasions = (await getDirectoryEntitiesData('occasions')) ?? [];
    const directoryOccasions = occasions.filter(
        (occasion) =>
            slugify(occasion.information.name) !== advent2026OccasionSlug,
    );

    return process.env.GREDICE_ADVENT_2026_RULES_PUBLISHED === '1'
        ? [advent2026LegalNotice, ...directoryOccasions]
        : directoryOccasions;
});
