import type { GameLocation } from './timeOfDay';

export { DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY } from './dayNightCycle';
export { defaultGameLocation } from './timeOfDay';

// Keep this function self-contained so the garden can inline it before paint.
export function getGardenClockTheme(
    now: number,
    { lat, lon }: GameLocation,
    alwaysDay: boolean,
) {
    if (alwaysDay) {
        return 'light';
    }

    const { PI, sin, cos, asin, atan2 } = Math;
    const radians = PI / 180;
    const days = (now - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
    // Apparent solar coordinates (Meeus ch. 25, as in SunCalc). A fixed
    // 69 s approximation for terrestrial time is sufficient for this theme.
    const centuries = (days + 69 / 86_400) / 36_525;
    const meanLongitude =
        (280.46646 + centuries * (36_000.76983 + centuries * 0.0003032)) *
        radians;
    const meanAnomaly =
        (357.52911 + centuries * (35_999.05029 - centuries * 0.0001537)) *
        radians;
    const equationOfCenter =
        (1.914602 - centuries * (0.004817 + centuries * 0.000014)) *
            sin(meanAnomaly) +
        (0.019993 - 0.000101 * centuries) * sin(2 * meanAnomaly) +
        0.000289 * sin(3 * meanAnomaly);
    const ascendingNode = (125.04 - 1934.136 * centuries) * radians;
    const longitude =
        meanLongitude +
        (equationOfCenter - 0.00569 - 0.00478 * sin(ascendingNode)) * radians;
    const obliquity =
        (23.439291 -
            centuries *
                (0.0130042 +
                    centuries * (0.00000016 - 0.000000504 * centuries)) +
            0.00256 * cos(ascendingNode)) *
        radians;
    const declination = asin(sin(obliquity) * sin(longitude));
    const rightAscension = atan2(
        cos(obliquity) * sin(longitude),
        cos(longitude),
    );
    const hourAngle =
        (280.46061837 + 360.98564736629 * days + lon) * radians -
        rightAscension;
    const latitude = lat * radians;
    const sineAltitude =
        sin(latitude) * sin(declination) +
        cos(latitude) * cos(declination) * cos(hourAngle);

    // SunCalc's sunrise/sunset threshold accounts for refraction and sun size.
    return sineAltitude >= sin(-0.833 * radians) ? 'light' : 'dark';
}
