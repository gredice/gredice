import { Vector3 } from 'three';
import type { GardenStack } from '../../types/Stack';
import { findDetailedInspectionFarmerTransform } from '../avatar/detailedInspectionFarmerPosition';
import { findGardenAvatarRoute } from '../avatar/gardenAvatarMovement';
import { findCatPath } from '../cats/catPathfinding';
import { findCowPath } from '../cows/cowPathfinding';
import { chooseFrogEscapePlan, findFrogHopPlan } from '../frogs/frogBehavior';
import { createHedgehogHabitats } from '../hedgehogs/hedgehogHabitat';
import { findHorseMovement } from '../horses/horseBehavior';
import {
    findRabbitFleePath,
    findRabbitPath,
    findRabbitPathToCandidate,
} from '../rabbits/rabbitNavigation';
import {
    findSlugPath,
    findSlugPathToCandidate,
} from '../slugs/slugPathfinding';
import { createSquirrelCachePlan } from '../squirrels/squirrelCaching';
import { createSquirrelHabitats } from '../squirrels/squirrelHabitat';
import { findSquirrelPathToCandidate } from '../squirrels/squirrelPathfinding';

function restoreStacks(stacks: GardenStack[] | undefined) {
    return stacks?.map(({ blocks, position }) => ({
        blocks,
        position: new Vector3(position.x, position.y, position.z),
    }));
}

type GardenInput<T extends { stacks: GardenStack[] | undefined }> = Omit<
    T,
    'stacks'
> & { stacks: GardenStack[] | undefined };

const operations = {
    avatar: findGardenAvatarRoute,
    cat: (input: Omit<Parameters<typeof findCatPath>[0], 'canTraverseEdge'>) =>
        findCatPath(input),
    cow: findCowPath,
    frogEscape: chooseFrogEscapePlan,
    frogHop: findFrogHopPlan,
    hedgehogHabitats: (
        input: GardenInput<Parameters<typeof createHedgehogHabitats>[0]>,
    ) =>
        createHedgehogHabitats({
            ...input,
            stacks: restoreStacks(input.stacks),
        }),
    horse: findHorseMovement,
    inspection: (
        input: GardenInput<
            Parameters<typeof findDetailedInspectionFarmerTransform>[0]
        >,
    ) =>
        findDetailedInspectionFarmerTransform({
            ...input,
            stacks: restoreStacks(input.stacks),
        }),
    rabbit: findRabbitPath,
    rabbitFlee: findRabbitFleePath,
    rabbitToCandidate: findRabbitPathToCandidate,
    slug: findSlugPath,
    slugToCandidate: findSlugPathToCandidate,
    squirrelToCandidate: findSquirrelPathToCandidate,
    squirrelCache: ({
        habitat,
        sequence,
    }: {
        habitat: Parameters<typeof createSquirrelCachePlan>[0];
        sequence: number;
    }) => {
        const restoreTarget = (target: typeof habitat.spawnTarget) => ({
            ...target,
            position: new Vector3(
                target.position.x,
                target.position.y,
                target.position.z,
            ),
        });
        return createSquirrelCachePlan(
            {
                ...habitat,
                spawnTarget: restoreTarget(habitat.spawnTarget),
                roamTargets: habitat.roamTargets.map(restoreTarget),
            },
            sequence,
        );
    },
    squirrelHabitats: (
        input: GardenInput<Parameters<typeof createSquirrelHabitats>[0]>,
    ) =>
        createSquirrelHabitats({
            ...input,
            stacks: restoreStacks(input.stacks),
        }),
};

type Operations = typeof operations;
export type PathfindingOperation = keyof Operations;
export type PathfindingInput<K extends PathfindingOperation> = Parameters<
    Operations[K]
>[0];
export type PathfindingOutput<K extends PathfindingOperation> = ReturnType<
    Operations[K]
>;
export type PathfindingRequest = {
    [K in PathfindingOperation]: {
        id: number;
        operation: K;
        input: PathfindingInput<K>;
    };
}[PathfindingOperation];
export type PathfindingResponse = {
    id: number;
    output?: PathfindingOutput<PathfindingOperation>;
};

declare const self: {
    onmessage: ((event: MessageEvent<PathfindingRequest>) => void) | null;
    postMessage: (response: PathfindingResponse) => void;
};

const solveByOperation: {
    [K in PathfindingOperation]: (
        input: PathfindingInput<K>,
    ) => PathfindingOutput<K>;
} = operations;

function solve<K extends PathfindingOperation>(request: {
    operation: K;
    input: PathfindingInput<K>;
}) {
    return solveByOperation[request.operation](request.input);
}

self.onmessage = ({ data }) => {
    try {
        self.postMessage({ id: data.id, output: solve(data) });
    } catch (error) {
        console.error('Garden pathfinding failed', error);
        self.postMessage({ id: data.id });
    }
};
