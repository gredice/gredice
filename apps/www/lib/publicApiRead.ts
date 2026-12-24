import 'server-only';

export const publicReadTimeoutMs = 3_000;

export async function readWithinDeadline<Result>(
    signal: AbortSignal,
    load: () => Promise<Result>,
) {
    signal.throwIfAborted();
    const aborted = Promise.withResolvers<never>();
    const onAbort = () => aborted.reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    try {
        return await Promise.race([load(), aborted.promise]);
    } finally {
        signal.removeEventListener('abort', onAbort);
    }
}

export function publicApiDiagnostics(response?: Response) {
    const contentType = response?.headers
        .get('content-type')
        ?.split(';')[0]
        ?.trim()
        .toLowerCase();
    const errorCode = response?.headers.get('x-vercel-error');
    const mitigation = response?.headers.get('x-vercel-mitigated');
    const requestId = response?.headers.get('x-vercel-id');
    return {
        apiRequestId:
            requestId && /^[a-zA-Z0-9:_-]{1,160}$/u.test(requestId)
                ? requestId
                : null,
        apiHasTiming: response?.headers.has('server-timing') ?? false,
        apiHasTrace: response?.headers.has('x-gredice-featured-trace') ?? false,
        apiContentType: contentType
            ? ['application/json', 'text/html', 'text/plain'].includes(
                  contentType,
              )
                ? contentType
                : 'other'
            : null,
        apiErrorCode:
            errorCode && /^[A-Z][A-Z0-9_]{0,99}$/u.test(errorCode)
                ? errorCode
                : null,
        apiMitigation:
            mitigation === 'challenge' || mitigation === 'deny'
                ? mitigation
                : null,
        apiRedirected: response?.redirected ?? false,
    };
}

// A status alone cannot distinguish edge challenges from access denials.
// Even an unrecognized (or empty) platform error must prevent recovery.
export function isPublicApiChallenge(
    response: Response,
    diagnostics: ReturnType<typeof publicApiDiagnostics>,
) {
    return (
        [403, 429].includes(response.status) &&
        diagnostics.apiMitigation === 'challenge' &&
        diagnostics.apiContentType === 'text/html' &&
        !response.headers.has('x-vercel-error') &&
        !response.headers.has('www-authenticate') &&
        !diagnostics.apiHasTrace &&
        !diagnostics.apiHasTiming &&
        !diagnostics.apiRedirected
    );
}

export class PublicApiResponseError extends Error {
    readonly details;
    readonly challenge;

    constructor(response: Response) {
        super('Public API request failed');
        this.details = {
            status: response.status,
            ...publicApiDiagnostics(response),
        };
        this.challenge = isPublicApiChallenge(response, this.details);
    }
}

export async function readPublicApi<T>({
    read,
    recover,
    failureMessage,
    recoveryMessage,
}: {
    read: (signal: AbortSignal) => Promise<T>;
    recover: (signal: AbortSignal) => Promise<T>;
    failureMessage: string;
    recoveryMessage: string;
}) {
    const startedAt = Date.now();
    const signal = AbortSignal.timeout(publicReadTimeoutMs);
    try {
        return await readWithinDeadline(signal, () => read(signal));
    } catch (error) {
        const responseError =
            error instanceof PublicApiResponseError ? error : null;
        let failure = error;
        if (responseError?.challenge) {
            try {
                const data = await readWithinDeadline(signal, () =>
                    recover(signal),
                );
                console.warn(recoveryMessage, {
                    ...responseError.details,
                    elapsedMs: Date.now() - startedAt,
                });
                return data;
            } catch (storageError) {
                failure = storageError;
            }
        }

        console.error(failureMessage, {
            ...responseError?.details,
            phase: responseError?.challenge ? 'storage-fallback' : 'api',
            errorName: failure instanceof Error ? failure.name : 'Unknown',
            elapsedMs: Date.now() - startedAt,
            timedOut: signal.aborted,
        });
        return null;
    }
}
