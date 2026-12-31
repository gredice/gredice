import { MathUtils } from 'three';
import {
    type GardenAvatarCollisionWorld,
    type GardenAvatarPoint,
    getGardenAvatarRoamTargets,
} from '../../entities/avatar/gardenAvatarMovement';
import type { GardenFootprintBox } from '../../scene/weather/gardenFootprint';

/**
 * Eyes of somebody who sat down on the ground to watch. From standing height
 * a small garden would lie below the picture.
 */
export const newYearEyeHeight = 0.8;

/** Look this many tiles past the nearest one for a better place. */
const searchDistance = 2.6;
/** Places near enough to compare what each of them sees. */
const searchCount = 14;
/** Anything this much above the ground can stand in front of the sky. */
const tallHeight = 0.9;
const crowdedDistance = 2.4;

const headingCount = 16;
const skyBins = 48;
const binAngle = (Math.PI * 2) / skyBins;
/** Half of what a wide screen shows to the sides. */
const viewHalfAngle = MathUtils.degToRad(42);
/** The show stands above this, so lower things only frame it. */
const freeElevation = MathUtils.degToRad(14);
/** Tops below this are under the lower edge of a wide screen. */
const shownElevation = MathUtils.degToRad(-17);

type Place = Pick<GardenAvatarPoint, 'x' | 'z'>;
type Obstacle = { radius: number; top: number; x: number; z: number };
type View = { place: GardenAvatarPoint; yaw: number };

function wrapAngle(angle: number) {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * Ground tiles, and what stands on them as tall as it looks. A walk only
 * needs to know what stops the feet, so there a tree ends at the knee.
 */
function getObstacles(
    world: GardenAvatarCollisionWorld,
    columns: readonly GardenFootprintBox[],
): Obstacle[] {
    return [
        ...world.surfaces.flatMap((surface) =>
            surface.kind === 'water'
                ? []
                : { radius: 0.5, top: surface.y, x: surface.x, z: surface.z },
        ),
        ...columns.map((box) => ({
            radius: Math.max(box.maxX - box.minX, box.maxZ - box.minZ) / 2,
            top: box.maxY,
            x: (box.minX + box.maxX) / 2,
            z: (box.minZ + box.maxZ) / 2,
        })),
    ];
}

/** What it costs to have tall things and other people right beside. */
function getCrowding(
    place: GardenAvatarPoint,
    obstacles: readonly Obstacle[],
    avoid: readonly Place[],
) {
    let price = 0;
    for (const { radius, top, x, z } of obstacles) {
        const height = top - place.y;
        if (height < tallHeight) continue;
        const gap = Math.max(0, Math.hypot(x - place.x, z - place.z) - radius);
        if (gap >= crowdedDistance) continue;
        price += (1 - gap / crowdedDistance) * Math.min(2.4, height) * 0.8;
    }
    for (const other of avoid) {
        if (Math.hypot(other.x - place.x, other.z - place.z) < 0.9) price += 4;
    }
    return price;
}

/**
 * The best side to face from here, and its price. Yaw 0 looks along -z and
 * grows to the left. The overview's own heading wins unless something tall
 * covers that sky, or the garden would be behind the viewer's back.
 */
function findHeading(
    place: GardenAvatarPoint,
    obstacles: readonly Obstacle[],
    preferredYaw: number,
) {
    const sky = new Float32Array(skyBins);
    const things: { weight: number; yaw: number }[] = [];
    for (const { radius, top, x, z } of obstacles) {
        const deltaX = x - place.x;
        const deltaZ = z - place.z;
        const distance = Math.hypot(deltaX, deltaZ);
        if (distance > 14 || distance < 0.6) continue;
        const yaw = Math.atan2(-deltaX, -deltaZ);
        const height = top - place.y;
        const shown =
            Math.atan2(height - newYearEyeHeight, distance) > shownElevation;
        things.push({ weight: shown ? 1 : 0.2, yaw });
        if (height < newYearEyeHeight) continue;
        const elevation = Math.atan2(
            height - newYearEyeHeight,
            Math.max(0.2, distance - radius),
        );
        const halfWidth = Math.atan2(radius, distance);
        for (let bin = 0; bin < skyBins; bin += 1) {
            if (Math.abs(wrapAngle(bin * binAngle - yaw)) > halfWidth) continue;
            sky[bin] = Math.max(sky[bin], elevation);
        }
    }

    // In a small garden the one tree there is must be worth turning to.
    const enough = MathUtils.clamp(
        things.reduce((sum, thing) => sum + thing.weight, 0) * 0.7,
        1,
        5,
    );
    let best = { price: Number.POSITIVE_INFINITY, yaw: preferredYaw };
    for (let step = 0; step < headingCount; step += 1) {
        const yaw = preferredYaw + (step / headingCount) * Math.PI * 2;
        let covered = 0;
        let weights = 0;
        for (let bin = 0; bin < skyBins; bin += 1) {
            const off = Math.abs(wrapAngle(bin * binAngle - yaw));
            if (off > viewHalfAngle) continue;
            const weight = 1 - (off / viewHalfAngle) * 0.5;
            weights += weight;
            covered += Math.max(0, sky[bin] - freeElevation) * weight;
        }
        let garden = 0;
        for (const thing of things) {
            if (Math.abs(wrapAngle(thing.yaw - yaw)) < viewHalfAngle) {
                garden += thing.weight;
            }
        }
        const price =
            covered / weights / MathUtils.degToRad(10) +
            (Math.abs(wrapAngle(yaw - preferredYaw)) / Math.PI) * 0.6 -
            Math.min(1, garden / enough) * 0.9 -
            Math.min(1, garden / 8) * 0.3;
        if (price < best.price - 0.001) best = { price, yaw };
    }
    return { price: best.price, yaw: wrapAngle(best.yaw) };
}

/** The middle of what is placed, above anything that stands there. */
function getGardenCentre(
    world: GardenAvatarCollisionWorld,
    obstacles: readonly Obstacle[],
): GardenAvatarPoint {
    const { surfaces } = world;
    if (surfaces.length === 0) return { x: 0, y: 0, z: 0 };
    const xs = surfaces.map((surface) => surface.x);
    const zs = surfaces.map((surface) => surface.z);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    let y = 0;
    for (const { radius, top, x: atX, z: atZ } of obstacles) {
        if (Math.hypot(atX - x, atZ - z) < radius + 0.4) y = Math.max(y, top);
    }
    return { x, y, z };
}

/**
 * Where to stand and what to face. It is the ground nearest to where the
 * overview looked, unless a tile a step or two away has clearly more sky or
 * more of the garden in front. A garden without ground gets its centre.
 */
export function findNewYearView({
    avoid = [],
    columns,
    preferredYaw,
    target,
    world,
}: {
    /** Places somebody already stands on. */
    avoid?: readonly Place[];
    /** What stands in the garden, from `resolveGardenFootprintVolumes`. */
    columns: readonly GardenFootprintBox[];
    /** The overview's own heading, which keeps the flight calm. */
    preferredYaw: number;
    target: Place;
    world: GardenAvatarCollisionWorld;
}): View {
    const obstacles = getObstacles(world, columns);
    const nearest = getGardenAvatarRoamTargets(world)
        .map((place) => ({
            distance: Math.hypot(place.x - target.x, place.z - target.z),
            place,
        }))
        .sort((left, right) => left.distance - right.distance);
    const first = nearest[0];
    if (!first) {
        const place = getGardenCentre(world, obstacles);
        return {
            place,
            yaw: findHeading(place, obstacles, preferredYaw).yaw,
        };
    }

    let best: View = { place: first.place, yaw: preferredYaw };
    let bestPrice = Number.POSITIVE_INFINITY;
    for (const { distance, place } of nearest.slice(0, searchCount)) {
        if (distance > first.distance + searchDistance) break;
        const heading = findHeading(place, obstacles, preferredYaw);
        const price =
            (distance - first.distance) * 0.35 +
            getCrowding(place, obstacles, avoid) +
            heading.price;
        if (price >= bestPrice) continue;
        best = { place, yaw: heading.yaw };
        bestPrice = price;
    }
    return best;
}
