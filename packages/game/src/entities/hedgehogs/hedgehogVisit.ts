import { Vector3 } from 'three';
import { hashSquirrelSeed } from '../squirrels/squirrelSpawning';
import {
    type HedgehogAct,
    hedgehogActSeconds,
    pickHedgehogActs,
} from './hedgehogActs';
import type { HedgehogHabitat } from './hedgehogHabitat';
export const hedgehogVisitLimits = {
    perScene: 1,
    cooldownMs: 240000,
    maxVisitSeconds: 45,
    speed: 0.38,
};
export type HedgehogClip = 'HedgehogIdle' | 'HedgehogWalk' | 'HedgehogSniff';
export type HedgehogSegment = {
    from: Vector3;
    to: Vector3;
    duration: number;
    clip: HedgehogClip;
    act?: HedgehogAct;
};
export function planHedgehogVisit(habitat: HedgehogHabitat, sequence: number) {
    const route = habitat.routes[sequence % habitat.routes.length];
    if (!route) return [];
    // Out of the shelter, over the doorstep and on to the target.
    const points = [habitat.portal, ...route];
    const segments: HedgehogSegment[] = [];
    const pause = (at: Vector3, duration: number, clip: HedgehogClip) =>
        segments.push({ from: at, to: at, duration, clip });
    const walk = (a: Vector3, b: Vector3) =>
        segments.push({
            from: a,
            to: b,
            duration: a.distanceTo(b) / hedgehogVisitLimits.speed,
            clip: 'HedgehogWalk',
        });
    const perform = (at: Vector3, act: HedgehogAct) =>
        segments.push({
            from: at,
            to: at,
            duration: hedgehogActSeconds[act],
            clip: 'HedgehogIdle',
            act,
        });
    const [far, near] = pickHedgehogActs(
        hashSquirrelSeed(habitat.id),
        sequence,
    );
    pause(habitat.portal, 2, 'HedgehogIdle');
    for (let i = 1; i < points.length; i++) walk(points[i - 1], points[i]);
    pause(points[points.length - 1], 3, 'HedgehogSniff');
    pause(points[points.length - 1], 2, 'HedgehogIdle');
    const end = points.length - 1;
    perform(points[end], far);
    // It stops once more halfway along the first stretch back.
    const halfway = points[end].clone().lerp(points[end - 1], 0.5);
    walk(points[end], halfway);
    perform(halfway, near);
    walk(halfway, points[end - 1]);
    for (let i = end - 1; i > 0; i--) walk(points[i], points[i - 1]);
    pause(habitat.portal, 2, 'HedgehogSniff');
    return segments;
}
export function sampleHedgehogVisit(
    segments: HedgehogSegment[],
    seconds: number,
) {
    let offset = 0;
    const firstWalk = segments.find(
        (segment) => segment.clip === 'HedgehogWalk',
    );
    let yaw = firstWalk
        ? Math.atan2(
              -(firstWalk.to.x - firstWalk.from.x),
              -(firstWalk.to.z - firstWalk.from.z),
          )
        : 0;
    for (const segment of segments) {
        if (segment.clip === 'HedgehogWalk')
            yaw = Math.atan2(
                -(segment.to.x - segment.from.x),
                -(segment.to.z - segment.from.z),
            );
        if (seconds < offset + segment.duration)
            return {
                position: segment.from
                    .clone()
                    .lerp(
                        segment.to,
                        Math.max(
                            0,
                            (seconds - offset) /
                                Math.max(0.001, segment.duration),
                        ),
                    ),
                yaw,
                clip: segment.clip,
                act: segment.act,
                clipTime: Math.max(0, seconds - offset),
                complete: false,
            };
        offset += segment.duration;
    }
    return {
        position: segments.at(-1)?.to.clone() ?? new Vector3(),
        yaw,
        clip: 'HedgehogIdle' satisfies HedgehogClip,
        clipTime: 0,
        complete: true,
    };
}
