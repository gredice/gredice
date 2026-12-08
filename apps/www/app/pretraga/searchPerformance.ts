import type { SearchCategoryValue } from '@gredice/ui/PublicChrome';

type SearchTarget = {
    query: string;
    category: SearchCategoryValue;
    page: number;
};

type SearchAction = 'query_change' | 'submit' | 'filter' | 'pagination';
type SoftSearchAction = 'query_change' | 'filter';
type SearchOutcome = 'results' | 'empty' | 'error';

const pendingDocumentNavigationKey = 'gredice.public-search-navigation';
const maxDurationMs = 60_000;

export function createSearchPerformanceTracker() {
    let pending: {
        action: SoftSearchAction;
        target: SearchTarget;
        startedAt: number;
    } | null = null;

    return {
        start(
            action: SoftSearchAction,
            target: SearchTarget,
            startedAt: number,
        ) {
            pending =
                target.query.trim().length >= 2
                    ? { action, target, startedAt }
                    : null;
        },
        finish(target: SearchTarget, now: number) {
            if (!pending) return undefined;
            if (now - pending.startedAt > maxDurationMs) {
                pending = null;
                return undefined;
            }
            if (
                pending.target.query !== target.query ||
                pending.target.category !== target.category ||
                pending.target.page !== target.page
            ) {
                return undefined;
            }

            const result = pending;
            pending = null;
            return result;
        },
        cancel() {
            pending = null;
        },
    };
}

const tracker = createSearchPerformanceTracker();

export function startSearchPerformance(
    action: SearchAction,
    target: SearchTarget,
) {
    const startedAt = performance.timeOrigin + performance.now();
    const queryLength = target.query.trim().length;
    const isDocumentNavigation = action === 'submit' || action === 'pagination';

    if (isDocumentNavigation) tracker.cancel();
    else tracker.start(action, target, startedAt);

    // Only the metadata needed to match a full navigation crosses documents.
    // The user's query stays in the URL and in memory for soft navigations.
    try {
        if (isDocumentNavigation && queryLength >= 2) {
            sessionStorage.setItem(
                pendingDocumentNavigationKey,
                JSON.stringify({
                    action,
                    category: target.category,
                    page: target.page,
                    queryLength,
                    startedAt,
                }),
            );
        } else {
            sessionStorage.removeItem(pendingDocumentNavigationKey);
        }
    } catch {
        // Storage can be blocked even while search itself remains available.
    }
}

function finishDocumentNavigation(target: SearchTarget) {
    try {
        const key = pendingDocumentNavigationKey;
        const serialized = sessionStorage.getItem(key);
        if (!serialized) return undefined;
        const timing: unknown = JSON.parse(serialized);
        if (
            !timing ||
            typeof timing !== 'object' ||
            !('startedAt' in timing) ||
            typeof timing.startedAt !== 'number' ||
            !Number.isFinite(timing.startedAt)
        ) {
            sessionStorage.removeItem(key);
            return undefined;
        }
        if (timing.startedAt >= performance.timeOrigin) return undefined;
        sessionStorage.removeItem(key);
        if (
            !('action' in timing) ||
            (timing.action !== 'submit' && timing.action !== 'pagination') ||
            !('category' in timing) ||
            timing.category !== target.category ||
            !('page' in timing) ||
            timing.page !== target.page ||
            !('queryLength' in timing) ||
            timing.queryLength !== target.query.trim().length
        ) {
            return undefined;
        }
        const [navigation] = performance.getEntriesByType('navigation');
        if (
            navigation &&
            'type' in navigation &&
            navigation.type !== 'navigate'
        ) {
            return undefined;
        }
        return { action: timing.action, startedAt: timing.startedAt };
    } catch {
        return undefined;
    }
}

export function finishSearchPerformance(
    target: SearchTarget,
    hasError: boolean,
    resultCount: number,
) {
    const now = performance.timeOrigin + performance.now();
    const timing =
        tracker.finish(target, now) ?? finishDocumentNavigation(target);
    if (!timing) return undefined;
    const durationMs = Math.round(now - timing.startedAt);
    if (durationMs < 0 || durationMs > maxDurationMs) return undefined;
    const outcome: SearchOutcome = hasError
        ? 'error'
        : resultCount === 0
          ? 'empty'
          : 'results';

    return {
        action: timing.action,
        outcome,
        duration_ms: durationMs,
        category: target.category,
        paged: target.page > 1,
        result_count: hasError ? 0 : resultCount,
    };
}
