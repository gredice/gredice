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
import {
    createSquirrelHabitats,
    planSquirrelHabitats,
} from '../squirrels/squirrelHabitat';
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
type SquirrelTerrain = Pick<
    PathfindingInput<'squirrelToCandidate'>,
    'blockedCells' | 'surfaces'
>;

export type PathfindingWorkerMessage =
    | PathfindingRequest
    | {
          id: number;
          operation: 'squirrelToCandidate';
          input: Omit<
              PathfindingInput<'squirrelToCandidate'>,
              keyof SquirrelTerrain
          >;
          squirrelTerrain: SquirrelTerrain | 'retained';
      }
    | { id: number; cancel: true };

export type PathfindingResponse = { id: number } & (
    | {
          status: 'completed';
          output: PathfindingOutput<PathfindingOperation>;
      }
    | { status: 'canceled' | 'unavailable' }
);

declare const self: {
    onmessage: ((event: MessageEvent<PathfindingWorkerMessage>) => void) | null;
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

const habitatJobs = new Map<number, AbortController>();
let squirrelTerrain: SquirrelTerrain | undefined;
const habitatSliceMs = 4;

async function solveSquirrelHabitats(
    id: number,
    input: PathfindingInput<'squirrelHabitats'>,
) {
    const controller = new AbortController();
    habitatJobs.set(id, controller);
    try {
        const plan = planSquirrelHabitats({
            ...input,
            stacks: restoreStacks(input.stacks),
        });
        while (!controller.signal.aborted) {
            const deadline = performance.now() + habitatSliceMs;
            do {
                const step = plan.next();
                if (step.done) {
                    self.postMessage({
                        id,
                        status: 'completed',
                        output: step.value,
                    });
                    return;
                }
            } while (performance.now() < deadline);
            // Yield a worker task so incoming interactions and cancellations
            // can run before the next batch of candidate searches.
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
        self.postMessage({ id, status: 'canceled' });
    } catch (error) {
        reportUnavailable(id, error);
    } finally {
        habitatJobs.delete(id);
    }
}

function reportUnavailable(id: number, error: unknown) {
    console.error('Garden pathfinding failed', error);
    self.postMessage({ id, status: 'unavailable' });
}

self.onmessage = ({ data }) => {
    if ('cancel' in data) {
        habitatJobs.get(data.id)?.abort();
        return;
    }
    if (data.operation === 'squirrelHabitats') {
        void solveSquirrelHabitats(data.id, data.input);
        return;
    }
    try {
        if ('squirrelTerrain' in data) {
            if (data.squirrelTerrain !== 'retained') {
                squirrelTerrain = data.squirrelTerrain;
            }
            if (!squirrelTerrain) {
                self.postMessage({ id: data.id, status: 'unavailable' });
                return;
            }
            self.postMessage({
                id: data.id,
                status: 'completed',
                output: findSquirrelPathToCandidate({
                    ...data.input,
                    ...squirrelTerrain,
                }),
            });
            return;
        }
        self.postMessage({
            id: data.id,
            status: 'completed',
            output: solve(data),
        });
    } catch (error) {
        reportUnavailable(data.id, error);
    }
};
