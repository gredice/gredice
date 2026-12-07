import type {
    PathfindingInput,
    PathfindingOperation,
    PathfindingOutput,
} from './pathfinding.worker';
import { requestPathfinding } from './pathfindingClient';

export type PathfindingPlan<K extends PathfindingOperation, T> = Generator<
    PathfindingInput<K>,
    T,
    PathfindingOutput<K> | undefined
>;

export async function runPathfindingPlan<K extends PathfindingOperation, T>(
    operation: K,
    plan: PathfindingPlan<K, T>,
    signal: AbortSignal,
    priority: 'background' | 'interaction',
): Promise<T | undefined> {
    let step = plan.next();
    while (!step.done) {
        const path = await requestPathfinding(
            operation,
            step.value,
            signal,
            priority,
        );
        if (signal.aborted) return;
        step = plan.next(path);
    }
    return step.value;
}

export function runLocalPathfindingPlan<Input, Output, T>(
    plan: Generator<Input, T, Output | undefined>,
    solve: (input: Input) => Output,
): T {
    let step = plan.next();
    while (!step.done) step = plan.next(solve(step.value));
    return step.value;
}
