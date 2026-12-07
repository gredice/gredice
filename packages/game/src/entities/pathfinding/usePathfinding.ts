import {
    startTransition,
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react';
import type {
    PathfindingInput,
    PathfindingOperation,
    PathfindingOutput,
} from './pathfinding.worker';
import { requestPathfindingResult } from './pathfindingClient';

/** An actor applies a result on its next simulation step, against its current clock. */
class PathfindingTask {
    private controller: AbortController | undefined;
    private ready: ((now: number) => void) | undefined;
    private terrain: { value: unknown } | undefined;
    private terrainChange: { interrupted: boolean } | null = null;

    get pending() {
        return this.controller !== undefined;
    }

    commitTerrain(terrain: unknown) {
        if (this.terrain && !Object.is(this.terrain.value, terrain)) {
            this.terrainChange = {
                interrupted:
                    this.pending || this.terrainChange?.interrupted === true,
            };
            this.cancel();
        }
        this.terrain = { value: terrain };
    }

    consumeTerrainChange() {
        const change = this.terrainChange;
        this.terrainChange = null;
        return change;
    }

    start<T>(
        plan: (signal: AbortSignal) => Promise<T>,
        apply: (result: T, now: number) => void,
    ) {
        this.cancel();
        // An input event can submit a new route after the terrain commit
        // and before the follower observes the revision on its next step.
        if (this.terrainChange) this.terrainChange.interrupted = true;
        const controller = new AbortController();
        this.controller = controller;
        void plan(controller.signal).then(
            (result) => {
                if (!controller.signal.aborted) {
                    this.ready = (now) => apply(result, now);
                }
            },
            (error: unknown) => {
                if (!controller.signal.aborted) {
                    this.cancel();
                    console.error('Could not plan Garden movement', error);
                }
            },
        );
    }

    apply(now: number) {
        const ready = this.ready;
        if (!ready) return;
        this.controller = undefined;
        this.ready = undefined;
        this.terrainChange = null;
        ready(now);
    }

    cancel() {
        this.controller?.abort();
        this.controller = undefined;
        this.ready = undefined;
    }
}

export function usePathfindingTask(terrain: unknown) {
    const task = useMemo(() => new PathfindingTask(), []);
    useLayoutEffect(() => task.commitTerrain(terrain), [task, terrain]);
    useLayoutEffect(() => () => task.cancel(), [task]);
    return task;
}

const retryLimit = 3;

export function usePathfindingResult<K extends PathfindingOperation>(
    operation: K,
    input: PathfindingInput<K> | null,
) {
    const [settled, setSettled] = useState<{
        input: PathfindingInput<K>;
        operation: K;
        output: PathfindingOutput<K> | null;
    }>();

    useEffect(() => {
        if (!input) return;
        const controller = new AbortController();
        let retryTimer: ReturnType<typeof setTimeout> | undefined;
        let retries = 0;
        async function request(currentInput: PathfindingInput<K>) {
            const result = await requestPathfindingResult(
                operation,
                currentInput,
                controller.signal,
            );
            if (controller.signal.aborted || result.status === 'canceled')
                return;
            if (
                result.status === 'unavailable' &&
                result.retryInMs !== undefined &&
                retries < retryLimit
            ) {
                retryTimer = setTimeout(
                    () => void request(currentInput),
                    Math.max(1, result.retryInMs) * 2 ** retries,
                );
                retries += 1;
                return;
            }
            startTransition(() =>
                setSettled({
                    input: currentInput,
                    operation,
                    output:
                        result.status === 'completed' ? result.output : null,
                }),
            );
        }
        void request(input);
        return () => {
            controller.abort();
            clearTimeout(retryTimer);
        };
    }, [input, operation]);

    return settled?.input === input && settled.operation === operation
        ? settled.output
        : undefined;
}
