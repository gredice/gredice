/** Return null on budget exhaustion, even if the Blob SDK ignores cancellation. */
export async function runBlobOperationBeforeDeadline<T>(
    deadline: number,
    operation: (abortSignal: AbortSignal) => Promise<T>,
) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) return null;

    const controller = new AbortController();
    const timeout = Promise.withResolvers<null>();
    const timer = setTimeout(() => {
        timeout.resolve(null);
        controller.abort();
    }, remainingMs);
    try {
        return await Promise.race([
            operation(controller.signal),
            timeout.promise,
        ]);
    } finally {
        clearTimeout(timer);
    }
}
