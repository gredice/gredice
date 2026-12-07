import type {
    PathfindingInput,
    PathfindingOperation,
    PathfindingOutput,
    PathfindingResponse,
} from './pathfinding.worker';

type Job = {
    id: number;
    priority: 'background' | 'interaction';
    send: (worker: Worker) => void;
    finish: (output?: PathfindingResponse['output']) => void;
};

const queue: Job[] = [];
let worker: Worker | undefined;
let active: Job | undefined;
let scheduled: (() => void) | undefined;
let timeLimit: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;
let retryAt = 0;

function fail() {
    clearTimeout(timeLimit);
    worker?.terminate();
    worker = undefined;
    retryAt = performance.now() + 5_000;
    active?.finish();
    active = undefined;
    for (const job of queue.splice(0)) job.finish();
}

function dispatch() {
    scheduled = undefined;
    if (active) return;

    active = queue.shift();
    if (!active) return;
    try {
        if (!worker) {
            worker = new Worker(
                new URL('./pathfinding.worker.ts', import.meta.url),
                {
                    type: 'module',
                },
            );
            worker.onmessage = ({
                data,
            }: MessageEvent<PathfindingResponse>) => {
                if (active?.id !== data.id) return;
                clearTimeout(timeLimit);
                const job = active;
                active = undefined;
                job.finish(data.output);
                schedule();
            };
            worker.onerror = fail;
            worker.onmessageerror = fail;
        }
        active.send(worker);
        timeLimit = setTimeout(fail, 15_000);
    } catch {
        fail();
    }
}

function schedule() {
    if (active || queue.length === 0) return;
    if (queue[0]?.priority === 'interaction') {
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

export function requestPathfinding<K extends PathfindingOperation>(
    operation: K,
    input: PathfindingInput<K>,
    signal: AbortSignal,
    priority: Job['priority'] = 'background',
): Promise<PathfindingOutput<K> | undefined> {
    if (
        typeof Worker === 'undefined' ||
        signal.aborted ||
        performance.now() < retryAt
    ) {
        return Promise.resolve(undefined);
    }

    return new Promise((resolve) => {
        const id = ++nextId;
        const finish: Job['finish'] = (output) => {
            signal.removeEventListener('abort', cancel);
            // The request id binds the response to this operation's output type.
            resolve(output as PathfindingOutput<K> | undefined);
        };
        const job: Job = {
            id,
            priority,
            send: (target) => target.postMessage({ id, operation, input }),
            finish,
        };
        const cancel = () => {
            const index = queue.indexOf(job);
            if (index !== -1) queue.splice(index, 1);
            finish();
            if (queue.length === 0) {
                scheduled?.();
                scheduled = undefined;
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
