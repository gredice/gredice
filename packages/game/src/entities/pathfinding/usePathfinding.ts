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
import { requestPathfinding } from './pathfindingClient';

/** An actor applies a result on its next simulation step, against its current clock. */
class PathfindingTask {
    private controller: AbortController | undefined;
    private ready: ((now: number) => void) | undefined;

    get pending() {
        return this.controller !== undefined;
    }

    start<T>(
        plan: (signal: AbortSignal) => Promise<T>,
        apply: (result: T, now: number) => void,
    ) {
        this.cancel();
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
    // biome-ignore lint/correctness/useExhaustiveDependencies: Terrain changes invalidate queued and completed routes.
    useLayoutEffect(() => () => task.cancel(), [task, terrain]);
    return task;
}

export function usePathfindingResult<K extends PathfindingOperation>(
    operation: K,
    input: PathfindingInput<K> | null,
) {
    const [settled, setSettled] = useState<{
        input: PathfindingInput<K>;
        output: PathfindingOutput<K> | undefined;
    }>();

    useEffect(() => {
        if (!input) return;
        const controller = new AbortController();
        void requestPathfinding(operation, input, controller.signal).then(
            (output) => {
                if (controller.signal.aborted) return;
                startTransition(() => setSettled({ input, output }));
            },
        );
        return () => controller.abort();
    }, [input, operation]);

    return settled?.input === input ? (settled.output ?? null) : undefined;
}
