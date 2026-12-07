import {
    type AnimalMovementCell,
    type AnimalMovementSurface,
    createAnimalMovementSurfaceQuery,
} from '../animals/animalMovementTerrain';
import { type CatPathPoint, findCatPath } from '../cats/catPathfinding';

export function cowPathStaysOnValidTerrain(
    path: CatPathPoint[],
    surfaces: AnimalMovementSurface[],
) {
    const querySurface = createAnimalMovementSurfaceQuery(surfaces);
    for (let index = 1; index < path.length; index += 1) {
        const from = path[index - 1];
        const to = path[index];
        if (!from || !to) {
            continue;
        }
        const distance = Math.hypot(to.x - from.x, to.z - from.z);
        const sampleCount = Math.max(1, Math.ceil(distance / 0.16));
        for (let sample = 0; sample <= sampleCount; sample += 1) {
            const progress = sample / sampleCount;
            const point = {
                x: from.x + (to.x - from.x) * progress,
                z: from.z + (to.z - from.z) * progress,
            };
            if (querySurface(point)?.kind !== 'ground') {
                return false;
            }
        }
    }
    return true;
}

export function findCowPath(input: {
    blockedCells: AnimalMovementCell[];
    from: CatPathPoint;
    surfaces: AnimalMovementSurface[];
    to: CatPathPoint;
}) {
    const path = findCatPath(input);
    return path.status !== 'unreachable' &&
        cowPathStaysOnValidTerrain(path.points, input.surfaces)
        ? path
        : null;
}
