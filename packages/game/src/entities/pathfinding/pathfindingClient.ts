import type {
    PathfindingInput,
    PathfindingOperation,
    PathfindingOutput,
    PathfindingResponse,
    PathfindingWorkerMessage,
} from './pathfinding.worker';

export type PathfindingRequestResult<K extends PathfindingOperation> =
    | { status: 'completed'; output: PathfindingOutput<K> }
    | { status: 'canceled' }
    | { status: 'unavailable'; retryInMs?: number };

type Job = {
    id: number;
    operation: PathfindingOperation;
    priority: 'background' | 'interaction';
    send: (worker: Worker) => void;
    finish: (result: PathfindingRequestResult<PathfindingOperation>) => void;
};

const queue: Job[] = [];
const active = new Map<
    number,
    { job: Job; timeout: ReturnType<typeof setTimeout> }
>();
const workerRetryDelayMs = 5_000;
let worker: Worker | undefined;
let scheduled: (() => void) | undefined;
let nextId = 0;
let retryAt = 0;
let sentSquirrelTerrain:
    | Pick<PathfindingInput<'squirrelToCandidate'>, 'blockedCells' | 'surfaces'>
    | undefined;

function fail() {
    scheduled?.();
    scheduled = undefined;
    worker?.terminate();
    worker = undefined;
    sentSquirrelTerrain = undefined;
    retryAt = performance.now() + workerRetryDelayMs;
    const failure = {
        status: 'unavailable',
        retryInMs: workerRetryDelayMs,
    } satisfies PathfindingRequestResult<PathfindingOperation>;
    for (const { job, timeout } of active.values()) {
        clearTimeout(timeout);
        job.finish(failure);
    }
    active.clear();
    for (const job of queue.splice(0)) job.finish(failure);
}

function canDispatch(job: Job) {
    if (active.size === 0) return true;
    if (active.size !== 1 || job.priority !== 'interaction') return false;
    const running = active.values().next().value?.job;
    // The habitat worker yields between slices. A short interaction can use
    // those gaps while ordinary background work still waits in FIFO order.
    return (
        running?.operation === 'squirrelHabitats' &&
        running.priority === 'background'
    );
}

function createWorker() {
    const target = new Worker(
        new URL('./pathfinding.worker.ts', import.meta.url),
        { type: 'module' },
    );
    target.onmessage = ({ data }: MessageEvent<PathfindingResponse>) => {
        if (worker !== target) return;
        const running = active.get(data.id);
        if (!running) return;
        clearTimeout(running.timeout);
        active.delete(data.id);
        if (data.status === 'unavailable') {
            running.job.finish({
                status: 'unavailable',
                retryInMs: workerRetryDelayMs,
            });
        } else if (data.status === 'completed') {
            running.job.finish({ status: 'completed', output: data.output });
        } else {
            running.job.finish({ status: 'canceled' });
        }
        schedule();
    };
    target.onerror = target.onmessageerror = () => {
        if (worker === target) fail();
    };
    return target;
}

function dispatch() {
    scheduled = undefined;
    const job = queue[0];
    if (!job || !canDispatch(job)) return;
    queue.shift();

    const timeout = setTimeout(fail, 15_000);
    active.set(job.id, { job, timeout });
    try {
        worker ??= createWorker();
        job.send(worker);
    } catch {
        fail();
    }
}

function schedule() {
    const job = queue[0];
    if (!job || !canDispatch(job)) return;
    if (job.priority === 'interaction') {
        scheduled?.();
        const timer = setTimeout(dispatch, 0);
        scheduled = () => clearTimeout(timer);
    } else if (!scheduled) {
        // Defer both worker startup and structured cloning during scene load.
        if (typeof window.requestIdleCallback === 'function') {
            const id = window.requestIdleCallback(dispatch, { timeout: 500 });
            scheduled = () => window.cancelIdleCallback(id);
        } else {
            const timer = setTimeout(dispatch, 32);
            scheduled = () => clearTimeout(timer);
        }
    }
}

function send<K extends PathfindingOperation>(
    target: Worker,
    id: number,
    operation: K,
    input: PathfindingInput<K>,
) {
    if (
        operation === 'squirrelToCandidate' &&
        'blockedCells' in input &&
        'surfaces' in input &&
        'candidates' in input &&
        'from' in input
    ) {
        // Squirrel habitats own an immutable blocker and surface pair. A new
        // array from either a garden switch or an edit replaces this snapshot.
        const { blockedCells, surfaces, candidates, from } = input;
        const terrain = { blockedCells, surfaces };
        const reuse =
            sentSquirrelTerrain?.blockedCells === blockedCells &&
            sentSquirrelTerrain.surfaces === surfaces;
        const message = {
            id,
            operation,
            input: { candidates, from },
            squirrelTerrain: reuse ? 'retained' : terrain,
        } satisfies PathfindingWorkerMessage;
        target.postMessage(message);
        sentSquirrelTerrain = terrain;
        return;
    }
    target.postMessage({ id, operation, input });
}

export function requestPathfindingResult<K extends PathfindingOperation>(
    operation: K,
    input: PathfindingInput<K>,
    signal: AbortSignal,
    priority: Job['priority'] = 'background',
): Promise<PathfindingRequestResult<K>> {
    if (signal.aborted) return Promise.resolve({ status: 'canceled' });
    if (typeof Worker === 'undefined')
        return Promise.resolve({ status: 'unavailable' });

    const retryInMs = retryAt - performance.now();
    if (retryInMs > 0) {
        return Promise.resolve({ status: 'unavailable', retryInMs });
    }

    return new Promise((resolve) => {
        const id = ++nextId;
        const finish: Job['finish'] = (result) => {
            signal.removeEventListener('abort', cancel);
            // The request id binds the response to this operation's output type.
            resolve(result as PathfindingRequestResult<K>);
        };
        const job: Job = {
            id,
            operation,
            priority,
            send: (target) => send(target, id, operation, input),
            finish,
        };
        const cancel = () => {
            const index = queue.indexOf(job);
            if (index !== -1) queue.splice(index, 1);
            if (index === 0) {
                scheduled?.();
                scheduled = undefined;
                schedule();
            }
            finish({ status: 'canceled' });
            if (operation === 'squirrelHabitats' && active.has(id)) {
                const message = {
                    id,
                    cancel: true,
                } satisfies PathfindingWorkerMessage;
                try {
                    worker?.postMessage(message);
                } catch {
                    fail();
                }
            }
        };
        if (priority === 'interaction') {
            const firstBackground = queue.findIndex(
                (entry) => entry.priority === 'background',
            );
            queue.splice(
                firstBackground === -1 ? queue.length : firstBackground,
                0,
                job,
            );
        } else {
            queue.push(job);
        }
        signal.addEventListener('abort', cancel, { once: true });
        schedule();
    });
}

export async function requestPathfinding<K extends PathfindingOperation>(
    operation: K,
    input: PathfindingInput<K>,
    signal: AbortSignal,
    priority?: Job['priority'],
): Promise<PathfindingOutput<K> | undefined> {
    const result = await requestPathfindingResult(
        operation,
        input,
        signal,
        priority,
    );
    return result.status === 'completed' ? result.output : undefined;
}
