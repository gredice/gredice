import type { GpuFrameFenceContext } from './gpuFramePacer';

type ContextLossRenderer = {
    forceContextLoss: () => void;
    getContext: () =>
        | GpuFrameFenceContext
        | Pick<WebGLRenderingContext, 'isContextLost'>;
};

type ContextLossTimers = {
    now: () => number;
    setTimeout: (callback: () => void, delayMs: number) => unknown;
};

// How often a deferred loss checks whether the GPU has finished.
export const contextLossPollMs = 50;
// The longest a deferred loss waits for the GPU before it loses the context.
export const contextLossMaximumWaitMs = 10_000;

const deferredRenderers = new WeakSet<ContextLossRenderer>();

const windowTimers: ContextLossTimers = {
    now: () => performance.now(),
    setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
};

function readFenceContext(
    renderer: ContextLossRenderer,
): GpuFrameFenceContext | null {
    const context = renderer.getContext();
    return 'fenceSync' in context ? context : null;
}

/**
 * Makes a renderer lose its WebGL context only once the GPU has finished the
 * scene's work.
 *
 * React Three Fiber loses the context inside the React commit that removes
 * its Canvas. Losing a context first waits for the GPU to finish everything
 * the context sent, so on a slow GPU (software WebGL on CI) the page's main
 * thread stops for as long as the scene's last frame takes: the commit is
 * not painted, and input and network responses wait. A fence lets the page
 * wait for that frame between tasks instead, and the context is lost once
 * nothing is left to wait for. It applies for the renderer's lifetime.
 */
export function deferContextLoss(
    renderer: ContextLossRenderer,
    timers: ContextLossTimers = windowTimers,
) {
    // StrictMode runs effects twice; one deferral is enough.
    if (deferredRenderers.has(renderer)) {
        return;
    }
    deferredRenderers.add(renderer);
    const loseContext = renderer.forceContextLoss.bind(renderer);
    renderer.forceContextLoss = () => {
        const context = readFenceContext(renderer);
        const sync =
            context && !context.isContextLost()
                ? context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0)
                : null;
        if (context === null || sync === null) {
            loseContext();
            return;
        }

        const startedAt = timers.now();
        const poll = () => {
            if (context.isContextLost()) {
                return;
            }
            const finished =
                context.getSyncParameter(sync, context.SYNC_STATUS) ===
                context.SIGNALED;
            if (
                !finished &&
                timers.now() - startedAt < contextLossMaximumWaitMs
            ) {
                timers.setTimeout(poll, contextLossPollMs);
                return;
            }
            context.deleteSync(sync);
            loseContext();
        };
        // A fence's status changes only between tasks.
        timers.setTimeout(poll, contextLossPollMs);
    };
}
