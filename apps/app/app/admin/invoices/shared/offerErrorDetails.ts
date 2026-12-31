import { neonPoolErrorDetails } from '@gredice/storage';

/**
 * What the log may say about an offer that was not saved. The database quotes
 * the customer's name and address, so its errors are named only by their code.
 * An error of our own has no code, and then its message is the only reason.
 */
export function offerErrorDetails(error: unknown) {
    const details = neonPoolErrorDetails(error);
    const cause = error instanceof Error ? (error.cause ?? error) : error;
    return details.code ||
        !(cause instanceof Error) ||
        cause.message.startsWith('Failed query')
        ? details
        : { ...details, reason: cause.message };
}
