import { clientPublic } from '@gredice/client';
import type { getFeaturedPublicGardenSummaries } from '@gredice/storage';
import 'server-only';
import { cache } from 'react';
import {
    isPublicApiChallenge,
    publicApiDiagnostics,
    publicReadTimeoutMs,
    readWithinDeadline,
} from '../lib/publicApiRead';
import {
    type LandingFeaturedGarden,
    landingFeaturedGardenLimit,
} from './landingGardenCarousel';

function selectLandingFeaturedGardens(
    items: Awaited<ReturnType<typeof getFeaturedPublicGardenSummaries>>,
): LandingFeaturedGarden[] {
    return items.slice(0, landingFeaturedGardenLimit).map((item) => ({
        garden: { id: item.garden.id, name: item.garden.name },
        owner: item.owner
            ? {
                  publicId: item.owner.publicId,
                  displayName: item.owner.displayName,
                  avatarUrl: item.owner.avatarUrl,
                  achievementCount: item.owner.achievementCount,
              }
            : null,
        dayPreviewImageUrl: item.dayPreviewImageUrl,
        nightPreviewImageUrl: item.nightPreviewImageUrl,
    }));
}

function featuredResponseDiagnostics(traceId: string, response?: Response) {
    return {
        ...publicApiDiagnostics(response),
        apiTiming: response?.headers.get('server-timing') ?? null,
        apiCacheStatus: response?.headers.get('x-vercel-cache') ?? null,
        apiTraceMatched:
            response?.headers.get('x-gredice-featured-trace') === traceId,
    };
}

const playwrightFeaturedGardensFixture: LandingFeaturedGarden[] = [
    {
        garden: {
            id: 99_999,
            name: 'Istaknuti testni vrt',
        },
        owner: {
            avatarUrl: null,
            displayName: 'Testni vrtlar',
        },
    },
];

export async function getLandingFeaturedGardens(): Promise<
    LandingFeaturedGarden[]
> {
    if (process.env.GREDICE_PLAYWRIGHT_FEATURED_GARDENS_FIXTURE === 'true') {
        return playwrightFeaturedGardensFixture;
    }

    const startedAt = Date.now();
    const traceId = crypto.randomUUID();
    const listSignal = AbortSignal.timeout(publicReadTimeoutMs);
    let listPhase = 'headers';
    let listHeadersMs: number | undefined;
    let apiHost: string | undefined;
    let apiDiagnostics = featuredResponseDiagnostics(traceId);
    try {
        const summaries = clientPublic().api.gardens.public.featured.summaries;
        apiHost = summaries.$url().hostname;
        const response = await readWithinDeadline(listSignal, () =>
            summaries.$get(undefined, {
                init: {
                    signal: listSignal,
                    cache: 'no-store',
                    headers: { 'x-gredice-featured-trace': traceId },
                },
            }),
        );
        listHeadersMs = Date.now() - startedAt;
        apiDiagnostics = featuredResponseDiagnostics(traceId, response);
        if (!response.ok) {
            if (isPublicApiChallenge(response, apiDiagnostics)) {
                // Recover this public read using the API's visibility gate.
                listPhase = 'storage-fallback';
                const items = await readWithinDeadline(listSignal, async () => {
                    const { getFeaturedPublicGardenSummaries } = await import(
                        '@gredice/storage'
                    );
                    listSignal.throwIfAborted();
                    return getFeaturedPublicGardenSummaries();
                });
                console.warn(
                    'Recovered featured gardens after edge challenge',
                    {
                        status: response.status,
                        elapsedMs: Date.now() - startedAt,
                        listHeadersMs,
                        apiHost,
                        ...apiDiagnostics,
                        traceId,
                    },
                );
                return selectLandingFeaturedGardens(items);
            }
            // A status alone cannot identify an application, deployment
            // protection or edge rejection. Keep bounded metadata for
            // correlation; never log response bodies, cookies or bypass tokens.
            console.error('Failed to fetch featured gardens for landing', {
                status: response.status,
                elapsedMs: Date.now() - startedAt,
                listHeadersMs,
                apiHost,
                ...apiDiagnostics,
                traceId,
            });
            return [];
        }

        listPhase = 'body';
        const { items } = await readWithinDeadline(listSignal, () =>
            response.json(),
        );
        const listDurationMs = Date.now() - startedAt;
        if (listDurationMs >= 2_500) {
            console.warn('Slow featured garden list for landing', {
                listDurationMs,
                listHeadersMs,
                listBodyMs: listDurationMs - listHeadersMs,
                apiHost,
                ...apiDiagnostics,
                traceId,
            });
        }
        listPhase = 'complete';
        return selectLandingFeaturedGardens(items);
    } catch (error) {
        console.error('Failed to prepare featured gardens for landing', {
            ...(listPhase === 'storage-fallback'
                ? { errorName: error instanceof Error ? error.name : 'Unknown' }
                : { error }),
            elapsedMs: Date.now() - startedAt,
            listPhase,
            listHeadersMs,
            listBodyMs:
                listPhase === 'body' && listHeadersMs !== undefined
                    ? Date.now() - startedAt - listHeadersMs
                    : undefined,
            apiHost,
            ...apiDiagnostics,
            traceId,
            timedOut: listSignal.aborted,
        });
        return [];
    }
}

// Share only within this render. The API rechecks garden and owner visibility
// on each request, so the next render must fetch its own summaries.
export const getDailyLandingFeaturedGardens = cache(getLandingFeaturedGardens);
