import {
    commitStripePaymentDiscoveryCheckpoint,
    getStripePaymentDiscoveryCheckpoint,
    getStripePaymentProcessingHealth,
    getStripePaymentRecoveryCursor,
    takeNextRecoverableStripePaymentCandidate,
} from '@gredice/storage';
import {
    getStripeCheckoutSessionDiscoveryPage,
    STRIPE_RECONCILIATION_REQUEST_TIMEOUT_MS,
} from '@gredice/stripe/server';
import { processCheckoutSessionForReconciliation } from './processCheckoutSession';
import {
    getStripeCheckoutProcessingMaintenanceResponse,
    isStripeCheckoutProcessingMaintenanceEnabled,
} from './stripeCheckoutProcessingMaintenance';

const recentCheckoutWindowMs = 3 * 24 * 60 * 60 * 1_000;
const discoveryOverlapMs = 5 * 60 * 1_000;
const invocationSoftBudgetMs = 45_000;
// A reconciliation processor can make two sequential five-second Stripe calls
// before database/fulfillment work. Stop admitting new candidates with 30
// seconds left in the soft budget so one slow candidate cannot crowd a second
// one against the platform's 60-second hard limit.
const recoveryStartReserveMs = 30_000;
const discoverySliceMs = invocationSoftBudgetMs - recoveryStartReserveMs;
// Shorten the Stripe timeout after a slow checkpoint. Leave the last
// fraction of a second for recovery instead of admitting a near-zero timeout.
const minimumDiscoveryRequestMs = 500;
const maximumDiscoveryPagesPerInvocation = 100;
const maximumRecoveryCandidatesPerInvocation = 50;
const maximumRecoveryCursorOperationsPerInvocation = 100;
const noStoreHeaders = { 'Cache-Control': 'private, no-store' };

export type StripeCheckoutReconciliationCronDependencies = {
    commitDiscovery: typeof commitStripePaymentDiscoveryCheckpoint;
    discoverPage: typeof getStripeCheckoutSessionDiscoveryPage;
    getDiscoveryCheckpoint: typeof getStripePaymentDiscoveryCheckpoint;
    getRecoveryCursor: typeof getStripePaymentRecoveryCursor;
    health: typeof getStripePaymentProcessingHealth;
    maintenanceEnabled: () => boolean;
    monotonicNowMs: () => number;
    now: () => Date;
    process: (stripePaymentId: string) => Promise<unknown>;
    takeRecoveryCandidate: typeof takeNextRecoverableStripePaymentCandidate;
};

const defaultDependencies: StripeCheckoutReconciliationCronDependencies = {
    commitDiscovery: commitStripePaymentDiscoveryCheckpoint,
    discoverPage: getStripeCheckoutSessionDiscoveryPage,
    getDiscoveryCheckpoint: getStripePaymentDiscoveryCheckpoint,
    getRecoveryCursor: getStripePaymentRecoveryCursor,
    health: getStripePaymentProcessingHealth,
    maintenanceEnabled: isStripeCheckoutProcessingMaintenanceEnabled,
    monotonicNowMs: () => performance.now(),
    now: () => new Date(),
    process: processCheckoutSessionForReconciliation,
    takeRecoveryCandidate: takeNextRecoverableStripePaymentCandidate,
};

function boundedErrorContext(error: unknown) {
    const errorName =
        error instanceof Error ? error.name.slice(0, 64) : 'UnknownError';
    const errorCode =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string' &&
        /^[A-Za-z0-9._:-]{1,64}$/u.test(error.code)
            ? error.code
            : undefined;
    return { errorCode, errorName };
}

function subtractMilliseconds(value: Date, milliseconds: number) {
    return new Date(value.getTime() - milliseconds);
}

function laterDate(left: Date, right: Date) {
    return left.getTime() >= right.getTime() ? left : right;
}

function isInitializedDiscoveryCheckpoint(
    checkpoint: Awaited<ReturnType<typeof getStripePaymentDiscoveryCheckpoint>>,
): checkpoint is Awaited<
    ReturnType<typeof getStripePaymentDiscoveryCheckpoint>
> & {
    exhaustiveUpperBound: Date;
    rangeGte: Date;
    rangeLte: Date;
} {
    return (
        checkpoint.exhaustiveUpperBound !== null &&
        checkpoint.rangeGte !== null &&
        checkpoint.rangeLte !== null
    );
}

async function runDiscovery({
    deadlineMs,
    dependencies,
    invocationNow,
}: {
    deadlineMs: number;
    dependencies: StripeCheckoutReconciliationCronDependencies;
    invocationNow: Date;
}) {
    let checkpointReadMs = 0;
    let checkpointInitializationMs = 0;
    let firstPageTimeoutMs: number | null = null;
    let budgetExhausted = false;
    let committedSessions = 0;
    let failed = false;
    let pagesFetched = 0;
    let rangeExhausted = false;
    let stale = false;

    const startedAtMs = dependencies.monotonicNowMs();
    try {
        let checkpoint = await dependencies
            .getDiscoveryCheckpoint()
            .finally(() => {
                checkpointReadMs = Math.round(
                    dependencies.monotonicNowMs() - startedAtMs,
                );
            });
        const readAtMs = dependencies.monotonicNowMs();
        if (
            !isInitializedDiscoveryCheckpoint(checkpoint) &&
            readAtMs + minimumDiscoveryRequestMs <= deadlineMs
        ) {
            const initialized = await dependencies
                .commitDiscovery({
                    enqueueStripePaymentIds: [],
                    expectedRevision: checkpoint.revision,
                    next: {
                        exhaustiveUpperBound: invocationNow,
                        rangeGte: subtractMilliseconds(
                            invocationNow,
                            recentCheckoutWindowMs,
                        ),
                        rangeLte: invocationNow,
                        startingAfter: null,
                    },
                    now: invocationNow,
                })
                .finally(() => {
                    checkpointInitializationMs = Math.round(
                        dependencies.monotonicNowMs() - readAtMs,
                    );
                });
            checkpoint = initialized.checkpoint;
            stale = initialized.status === 'stale';
        }

        while (!stale && pagesFetched < maximumDiscoveryPagesPerInvocation) {
            const remainingMs = Math.floor(
                deadlineMs - dependencies.monotonicNowMs(),
            );
            if (remainingMs < minimumDiscoveryRequestMs) {
                budgetExhausted = true;
                break;
            }
            if (!isInitializedDiscoveryCheckpoint(checkpoint)) {
                throw new Error(
                    'Stripe checkout discovery checkpoint is not initialized',
                );
            }

            const timeoutMs = Math.min(
                remainingMs,
                STRIPE_RECONCILIATION_REQUEST_TIMEOUT_MS,
            );
            firstPageTimeoutMs ??= timeoutMs;
            const page = await dependencies.discoverPage({
                rangeGte: checkpoint.rangeGte,
                rangeLte: checkpoint.rangeLte,
                startingAfter: checkpoint.startingAfter,
                timeoutMs,
            });
            pagesFetched += 1;
            const exhaustedThroughInvocation =
                !page.hasMore &&
                checkpoint.rangeLte.getTime() >= invocationNow.getTime();
            const nextUpperBound = laterDate(
                invocationNow,
                checkpoint.exhaustiveUpperBound,
            );
            const next = page.hasMore
                ? {
                      exhaustiveUpperBound: checkpoint.exhaustiveUpperBound,
                      rangeGte: checkpoint.rangeGte,
                      rangeLte: checkpoint.rangeLte,
                      startingAfter: page.nextStartingAfter,
                  }
                : {
                      exhaustiveUpperBound: nextUpperBound,
                      rangeGte: subtractMilliseconds(
                          checkpoint.exhaustiveUpperBound,
                          discoveryOverlapMs,
                      ),
                      rangeLte: nextUpperBound,
                      startingAfter: null,
                  };
            const commit = await dependencies.commitDiscovery({
                enqueueStripePaymentIds: page.sessions.map(
                    (session) => session.id,
                ),
                expectedRevision: checkpoint.revision,
                next,
                now: invocationNow,
            });
            checkpoint = commit.checkpoint;
            if (commit.status === 'stale') {
                stale = true;
                break;
            }
            committedSessions += page.sessions.length;
            if (exhaustedThroughInvocation) {
                rangeExhausted = true;
                break;
            }
        }
    } catch (error) {
        failed = true;
        console.error('stripe_payment.reconciliation.discovery_failed', {
            ...boundedErrorContext(error),
        });
    }

    return {
        budgetExhausted,
        checkpointReadMs,
        checkpointInitializationMs,
        committedSessions,
        failed,
        firstPageTimeoutMs,
        pagesFetched,
        rangeExhausted,
        stale,
    };
}

async function runRecovery({
    deadlineMs,
    dependencies,
}: {
    deadlineMs: number;
    dependencies: StripeCheckoutReconciliationCronDependencies;
}) {
    const canStart = () =>
        dependencies.monotonicNowMs() + recoveryStartReserveMs <= deadlineMs;
    let budgetExhausted = false;
    let candidatesTaken = 0;
    let cycleComplete = false;
    let failed = false;
    let failures = 0;
    let processed = 0;
    let staleReads = 0;
    let cursorOperations = 0;

    try {
        let cursor = canStart() ? await dependencies.getRecoveryCursor() : null;
        while (
            candidatesTaken < maximumRecoveryCandidatesPerInvocation &&
            cursorOperations < maximumRecoveryCursorOperationsPerInvocation
        ) {
            if (!cursor || !canStart()) {
                budgetExhausted = true;
                break;
            }
            const candidate = await dependencies.takeRecoveryCandidate({
                expectedRevision: cursor.revision,
                now: dependencies.now(),
            });
            cursorOperations += 1;
            cursor = candidate.cursor;
            if (candidate.status === 'stale') {
                staleReads += 1;
                continue;
            }
            if (candidate.status === 'cycle_complete') {
                cycleComplete = true;
                break;
            }

            candidatesTaken += 1;
            // Taking advances the scheduler, not the payment claim. If the
            // lookup ran long, leave this claim eligible for the next cycle.
            if (!canStart()) {
                budgetExhausted = true;
                break;
            }
            try {
                await dependencies.process(candidate.candidate.stripePaymentId);
                processed += 1;
            } catch (error) {
                failures += 1;
                console.error(
                    'stripe_payment.reconciliation.processing_failed',
                    {
                        ...boundedErrorContext(error),
                        schedulerId: candidate.candidate.schedulerId,
                        stripePaymentId: candidate.candidate.stripePaymentId,
                    },
                );
            }
        }
    } catch (error) {
        failed = true;
        console.error('stripe_payment.reconciliation.recovery_failed', {
            ...boundedErrorContext(error),
        });
    }

    return {
        budgetExhausted,
        candidateLimitReached:
            !cycleComplete &&
            (candidatesTaken >= maximumRecoveryCandidatesPerInvocation ||
                cursorOperations >=
                    maximumRecoveryCursorOperationsPerInvocation),
        candidatesTaken,
        cycleComplete,
        failed,
        failures,
        processed,
        staleReads,
    };
}

export async function handleStripeCheckoutReconciliationCron(
    request: Request,
    dependencies: Partial<StripeCheckoutReconciliationCronDependencies> = {},
) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (
        !cronSecret ||
        request.headers.get('authorization') !== `Bearer ${cronSecret}`
    ) {
        return new Response('Unauthorized', {
            headers: noStoreHeaders,
            status: 401,
        });
    }

    const resolved = { ...defaultDependencies, ...dependencies };
    if (resolved.maintenanceEnabled()) {
        return getStripeCheckoutProcessingMaintenanceResponse('cron');
    }

    const invocationNow = resolved.now();
    const startedAtMs = resolved.monotonicNowMs();
    const discoveryDeadlineMs = startedAtMs + discoverySliceMs;
    const invocationDeadlineMs = startedAtMs + invocationSoftBudgetMs;
    const discovery = await runDiscovery({
        deadlineMs: discoveryDeadlineMs,
        dependencies: resolved,
        invocationNow,
    });
    const discoveryEndedAtMs = resolved.monotonicNowMs();
    const recovery = await runRecovery({
        deadlineMs: invocationDeadlineMs,
        dependencies: resolved,
    });
    console.info('stripe_payment.reconciliation.progress', {
        checkpointReadMs: discovery.checkpointReadMs,
        checkpointInitializationMs: discovery.checkpointInitializationMs,
        discoveryDurationMs: Math.round(discoveryEndedAtMs - startedAtMs),
        discoveryFirstPageTimeoutMs: discovery.firstPageTimeoutMs,
        discoveryBudgetExhausted: discovery.budgetExhausted,
        discoveryPages: discovery.pagesFetched,
        discoveryRangeExhausted: discovery.rangeExhausted,
        discoverySessions: discovery.committedSessions,
        discoveryStale: discovery.stale,
        recoveryDurationMs: Math.round(
            resolved.monotonicNowMs() - discoveryEndedAtMs,
        ),
        recoveryBudgetExhausted: recovery.budgetExhausted,
        recoveryCandidates: recovery.candidatesTaken,
        recoveryCycleComplete: recovery.cycleComplete,
        recoveryProcessed: recovery.processed,
        recoveryFailures: recovery.failures,
        recoveryStaleReads: recovery.staleReads,
    });

    try {
        const observedAt = resolved.now();
        const health = await resolved.health({ now: observedAt });
        const claimsHealthy =
            health.queuedCount === 0 &&
            health.dueRetryableCount === 0 &&
            health.expiredLeaseCount === 0 &&
            health.manualReviewCount === 0;
        const failed =
            discovery.failed || recovery.failed || recovery.failures > 0;
        const success =
            !failed &&
            discovery.rangeExhausted &&
            recovery.cycleComplete &&
            claimsHealthy;
        const status = failed ? 500 : success ? 200 : 503;
        console.info('stripe_payment.reconciliation.health', {
            ...health,
            observedAt: observedAt.toISOString(),
        });

        return Response.json(
            {
                checkoutSessionDiscoveryPages: discovery.pagesFetched,
                checkoutSessionDiscoveryBudgetExhausted:
                    discovery.budgetExhausted,
                checkoutSessionDiscoveryStale: discovery.stale,
                checkoutSessionDiscoveryTruncated: !discovery.rangeExhausted,
                discoveredCheckoutSessions: discovery.committedSessions,
                failedCheckoutSessions: recovery.failures,
                health,
                processedCheckoutSessions: recovery.processed,
                recoverableCheckoutSessions: recovery.candidatesTaken,
                recoveryCycleComplete: recovery.cycleComplete,
                recoveryBudgetExhausted: recovery.budgetExhausted,
                recoveryCandidateLimitReached: recovery.candidateLimitReached,
                success,
            },
            { headers: noStoreHeaders, status },
        );
    } catch (error) {
        console.error('stripe_payment.reconciliation.failed', {
            ...boundedErrorContext(error),
        });
        return Response.json(
            { success: false },
            { headers: noStoreHeaders, status: 500 },
        );
    }
}
