import {
    type FireworkDebugRequest,
    isFireworkDebugPlay,
} from '@gredice/game/firework-debug';

/** Above the middle of the mock garden, about where a box would end. */
const defaultPoint = { x: 0, y: 0.9, z: 0 };
const pointGap = 2;
const mostPoints = 6;

function readNumber(value: string | undefined, fallback: number) {
    const parsed = value ? Number(value) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : fallback;
}

/** Points in a row to the right of the first, as the first view shows it. */
export function createFireworkPoints(count: number, first = defaultPoint) {
    return Array.from({ length: count }, (_, index) => ({
        ...first,
        x: first.x - index * pointGap,
        z: first.z + index * pointGap,
    }));
}

/**
 * `fire=` a box or an effect, `at=` the second to start from, `hold=1` to
 * stand still on it, `count=` how many at once and `point=x,y,z`.
 */
export function resolveGameProfileFireworks({
    at,
    count,
    fire,
    hold,
    point,
}: Record<
    'at' | 'count' | 'fire' | 'hold' | 'point',
    string | undefined
>): FireworkDebugRequest | undefined {
    if (!isFireworkDebugPlay(fire)) return undefined;
    const [x, y, z] = point?.split(',') ?? [];
    return {
        at: Math.max(0, readNumber(at, 0)),
        hold: hold === '1',
        play: fire,
        positions: createFireworkPoints(
            Math.min(mostPoints, Math.max(1, Math.round(readNumber(count, 1)))),
            {
                x: readNumber(x, defaultPoint.x),
                y: readNumber(y, defaultPoint.y),
                z: readNumber(z, defaultPoint.z),
            },
        ),
        run: 1,
    };
}
