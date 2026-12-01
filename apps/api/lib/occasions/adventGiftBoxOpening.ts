import { TZDate } from '@date-fns/tz';
import {
    advent2026GiftBoxUnlockAt,
    advent2026GiftBoxVariant,
} from '@gredice/js/adventGiftBoxes';

export const defaultLegacyGiftBoxTimeZone = 'Europe/Paris';

function legacyGiftBoxTimeZone(accountTimeZone: string) {
    try {
        new Intl.DateTimeFormat('hr-HR', { timeZone: accountTimeZone });
        return accountTimeZone;
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return defaultLegacyGiftBoxTimeZone;
    }
}

export function getAdventGiftBoxOpening(
    variant: number | null,
    accountTimeZone: string,
) {
    if (variant === advent2026GiftBoxVariant) {
        return {
            unlocksAt: new Date(advent2026GiftBoxUnlockAt),
            timeZone: 'Europe/Zagreb',
        };
    }

    const timeZone = legacyGiftBoxTimeZone(accountTimeZone);
    return {
        unlocksAt: new Date(
            new TZDate(2025, 11, 25, 0, 0, 0, 0, timeZone).getTime(),
        ),
        timeZone,
    };
}
