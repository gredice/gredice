import { KnownPages } from '../knownPages';
import type { GameModalHelp } from '../shared-ui/game-modal';

/**
 * The guide each profile section opens from the help medallion of the
 * overview modal, keyed by the `pregled` section value.
 */
export const overviewSectionHelp: Partial<Record<string, GameModalHelp>> = {
    generalno: {
        href: KnownPages.GrediceExperience,
        label: 'Vodič kroz XP i razine',
    },
    postignuca: {
        href: KnownPages.GrediceAchievements,
        label: 'Vodič kroz sva postignuća',
    },
    preporuke: {
        href: KnownPages.GrediceReferrals,
        label: 'Vodič kroz preporuke',
    },
};
