// A stalled fetch must release the replay lock, including when the server
// sent headers but the connection failed before the receipt arrived.
export const deliverySyncTimeoutMs = 15_000;

export async function fetchDeliverySyncJson(
    path: string,
    init: RequestInit,
    fetcher = fetch,
) {
    const controller = new AbortController();
    const cancel = () => controller.abort(init.signal?.reason);
    if (init.signal?.aborted) cancel();
    else init.signal?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(
        () =>
            controller.abort(
                new DOMException('Delivery sync timed out', 'TimeoutError'),
            ),
        deliverySyncTimeoutMs,
    );
    try {
        const response = await fetcher(path, {
            ...init,
            signal: controller.signal,
        });
        const data: unknown = await response.json().catch(() => null);
        controller.signal.throwIfAborted();
        return { response, data };
    } finally {
        clearTimeout(timer);
        init.signal?.removeEventListener('abort', cancel);
    }
}

export function deliverySyncFailure(cause: unknown): {
    status: 'retryable-failure';
    code: 'timeout' | 'offline';
} {
    return {
        status: 'retryable-failure',
        code:
            cause instanceof DOMException && cause.name === 'TimeoutError'
                ? 'timeout'
                : 'offline',
    };
}
