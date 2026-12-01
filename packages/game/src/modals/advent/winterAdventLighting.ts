import type { CSSProperties } from 'react';
import {
    getVisualDaylightAmount,
    getVisualNightAmount,
} from '../../scene/visualDayNight';

type WinterAdventLightingStyle = CSSProperties &
    Record<'--winter-daylight', string> &
    Record<'--winter-sun' | '--winter-night', number>;

/**
 * The light of the calendar's winter scene, from the game clock. Only the
 * scene follows it: the card, the doors and the text on them follow the
 * light and dark theme like every other game piece.
 */
export function getWinterAdventLighting(timeOfDay: number) {
    const daylight = getVisualDaylightAmount(timeOfDay);
    const night = getVisualNightAmount(timeOfDay);
    const phase: 'day' | 'night' | 'dawn' | 'dusk' =
        daylight > 0.98
            ? 'day'
            : daylight < 0.02
              ? 'night'
              : timeOfDay < 0.5
                ? 'dawn'
                : 'dusk';
    const style: WinterAdventLightingStyle = {
        '--winter-daylight': `${daylight * 100}%`,
        '--winter-sun': daylight,
        '--winter-night': night,
    };

    return { daylight, night, phase, style };
}
