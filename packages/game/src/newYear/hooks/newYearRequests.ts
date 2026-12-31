import { clientAuthenticated } from '@gredice/client';

/** Per person: signing in as somebody else must not show their status. */
export const newYearStatusKey = (userId: string | null) => [
    'occasions',
    'new-year',
    'status',
    userId,
];

export class NewYearRequestError extends Error {
    constructor(
        readonly status: number,
        readonly code?: string,
    ) {
        super(`New Year request failed (${status})`);
    }

    static async from(response: Response) {
        const body: unknown = await response.json().catch(() => null);
        const code =
            body &&
            typeof body === 'object' &&
            'code' in body &&
            typeof body.code === 'string'
                ? body.code
                : undefined;
        return new NewYearRequestError(response.status, code);
    }
}

/** The server answered and asking again would not change it. */
export function isNewYearRequestRefused(error: unknown) {
    return (
        error instanceof NewYearRequestError &&
        error.status < 500 &&
        error.status !== 408 &&
        error.status !== 429
    );
}

/** The status, with how far the server's clock is ahead of this device's. */
export async function getNewYearStatus(signal: AbortSignal) {
    const response = await clientAuthenticated().api.occasions['new-year'].$get(
        undefined,
        { init: { cache: 'no-store', signal } },
    );
    if (!response.ok) throw await NewYearRequestError.from(response);
    const status = await response.json();
    return {
        ...status,
        clockOffset: Date.parse(status.serverTime) - Date.now(),
    };
}

export type NewYearStatus = Awaited<ReturnType<typeof getNewYearStatus>>;

/** A phone that loses its signal must not leave the dialog waiting. */
const startTimeoutMs = 15_000;

export async function postNewYearStart(attemptId: string) {
    const response = await clientAuthenticated().api.occasions[
        'new-year'
    ].start.$post(
        { json: { attemptId } },
        { init: { signal: AbortSignal.timeout(startTimeoutMs) } },
    );
    if (!response.ok) throw await NewYearRequestError.from(response);
    return response.json();
}
