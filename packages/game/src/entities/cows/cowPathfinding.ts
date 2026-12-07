import {
    type AnimalMovementCell,
    type AnimalMovementSurface,
    canAnimalTraverseGroundSegment,
    createAnimalMovementSurfaceQuery,
} from '../animals/animalMovementTerrain';
import { type CatPathPoint, findCatPath } from '../cats/catPathfinding';

const cowMaxGroundStepHeight = 0.42;

export function cowPathStaysOnValidTerrain(
    path: CatPathPoint[],
    surfaces: AnimalMovementSurface[],
) {
    const querySurface = createAnimalMovementSurfaceQuery(surfaces);
    return path.every((to, index) => {
        const from = path[index - 1];
        return (
            !from ||
            canAnimalTraverseGroundSegment({
                from,
                maxStepHeight: cowMaxGroundStepHeight,
                querySurface,
                to,
            })
        );
    });
}

export function findCowPath(input: {
    allowBlockedTarget?: boolean;
    blockedCells: AnimalMovementCell[];
    from: CatPathPoint;
    surfaces: AnimalMovementSurface[];
    to: CatPathPoint;
}) {
    const path = findCatPath({
        ...input,
        allowBlockedTarget: input.allowBlockedTarget ?? false,
        maxGroundStepHeight: cowMaxGroundStepHeight,
        traversableCells: input.surfaces.filter(
            (surface) => surface.kind === 'ground',
        ),
    });
    return path.status === 'unreachable' ? null : path;
}
