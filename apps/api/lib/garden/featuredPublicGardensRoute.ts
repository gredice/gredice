import { publicSecurity } from '../docs/security';
import { describeRoute } from '../http/apiOpenApi';
import { defineApiRoute } from '../http/apiRoute';
import { parseFeaturedGardenTraceId } from './featuredGardenTrace';

export function featuredPublicGardensRoute(
    getGardens: () => Promise<{ id: number }[]>,
) {
    return defineApiRoute()(
        '/public/featured',
        describeRoute({
            description:
                'Get up to ten current public garden IDs, ordered by likes, active plants and most recent update. Fetch public details to recheck visibility and load the garden and its members.',
            security: publicSecurity,
        }),
        async (context) => {
            const startedAt = performance.now();
            const traceId = parseFeaturedGardenTraceId(
                context.req.header('x-gredice-featured-trace'),
            );
            if (traceId) {
                console.info('Featured garden list request started', {
                    traceId,
                });
            }
            try {
                const items = await getGardens();
                const durationMs = performance.now() - startedAt;
                if (traceId) {
                    console.info('Featured garden list request completed', {
                        traceId,
                        durationMs,
                    });
                }
                // Detail reads recheck visibility. Keep the list itself fresh.
                context.header('Cache-Control', 'no-store');
                context.header(
                    'Server-Timing',
                    `featured-list;dur=${durationMs.toFixed(1)}`,
                );
                return context.json({ items });
            } catch (error) {
                console.error('Featured garden list request failed', {
                    traceId,
                    durationMs: performance.now() - startedAt,
                    errorName: error instanceof Error ? error.name : 'Unknown',
                });
                return context.text('Internal Server Error', 500);
            }
        },
    );
}
