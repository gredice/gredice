/**
 * The WebGL2 fence calls a pacer needs. Taking only these keeps the pacer
 * testable without a browser.
 */
export type GpuFrameFenceContext = Pick<
    WebGL2RenderingContext,
    | 'SIGNALED'
    | 'SYNC_GPU_COMMANDS_COMPLETE'
    | 'SYNC_STATUS'
    | 'UNSIGNALED'
    | 'deleteSync'
    | 'fenceSync'
    | 'getSyncParameter'
    | 'isContextLost'
    | 'isSync'
>;

/** A fence and the context that made it. */
export type GpuFence = {
    context: GpuFrameFenceContext;
    sync: WebGLSync;
};

/**
 * Holds a scene's next frame until the GPU has finished the previous one.
 *
 * On software WebGL (SwiftShader on CI, or a browser that blocks the GPU) a
 * frame that brings new shaders or render targets can take seconds to finish.
 * Without pacing the next frame queues behind it, and its first synchronous
 * WebGL call, such as a new program's link check or a framebuffer status,
 * blocks the page's main thread until the GPU catches up. Clicks, network
 * responses and React commits wait with it. A fence after each frame lets
 * the scene wait between tasks instead, so the page stays responsive.
 *
 * Browsers often report a fence one frame late, even on a fast GPU, so a
 * paced scene can drop frames there. Use it for a scene behind interactive
 * UI, where responsiveness matters more than the frame rate.
 */
export class GpuFramePacer {
    private pending: GpuFence | null = null;

    /** True while the GPU is still working on the previous frame. */
    isGpuBusy() {
        const pending = this.pending;
        if (pending === null) {
            return false;
        }

        if (isFenceUnsignaled(pending)) {
            return true;
        }

        this.release();
        return false;
    }

    /** Marks the end of a frame's commands, so the next frame can wait for them. */
    recordFrame(context: GpuFrameFenceContext | null) {
        this.release();
        if (context === null || context.isContextLost()) {
            return;
        }

        const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync !== null) {
            this.pending = { context, sync };
        }
    }

    /** Deletes the pending fence, if any. */
    release() {
        const pending = this.pending;
        this.pending = null;
        if (pending !== null) {
            deleteFence(pending);
        }
    }
}

/**
 * True only while a fence still waits for the GPU. A lost context reports
 * nothing, and a fence from before a lost and restored context is no longer
 * valid and never signals, so both count as finished.
 */
export function isFenceUnsignaled({ context, sync }: GpuFence) {
    return (
        !context.isContextLost() &&
        context.getSyncParameter(sync, context.SYNC_STATUS) ===
            context.UNSIGNALED
    );
}

/** Deletes a fence unless its context already did. */
export function deleteFence({ context, sync }: GpuFence) {
    // A lost context deletes its objects itself, and a fence from before a
    // restored context is no longer one of its objects.
    if (!context.isContextLost() && context.isSync(sync)) {
        context.deleteSync(sync);
    }
}
