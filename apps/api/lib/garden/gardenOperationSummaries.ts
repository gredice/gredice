import { getAppliedRaisedBedOperationSummariesForGarden } from '@gredice/storage';
import { getVercelOidcTokenSync } from '@vercel/functions/oidc';
import { z } from 'zod';

const path = '/api/internal/garden/operation-summaries';
const nativeBudgetMs = 200;
// Let hot workers finish alone and overlap slow worker calls with local replay.
const fallbackDelayMs = 100;
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

const timestamp = z.iso
    .datetime({ precision: 3 })
    .transform((value) => new Date(value));
const summaries = z.array(
    z.object({
        id: z.number().int().positive(),
        entityId: z.number().int().positive(),
        raisedBedId: z.number().int().positive(),
        raisedBedFieldId: z.number().int().positive().nullable(),
        status: z.enum([
            'new',
            'planned',
            'pendingVerification',
            'completed',
            'blocked',
            'failed',
            'canceled',
        ]),
        createdAt: timestamp,
        scheduledDate: timestamp.optional(),
        completedAt: timestamp.optional(),
    }),
);

function getWorkerOrigin() {
    if (process.env.VERCEL_ENV === 'production') {
        return 'https://api.gredice.com';
    }
    if (process.env.VERCEL_ENV === 'preview') {
        const host = process.env.VERCEL_URL;
        return host && /^[a-z0-9-]+\.vercel\.app$/.test(host)
            ? `https://${host}`
            : undefined;
    }
    if (process.env.TEST_ENV === '1') {
        const origin = URL.parse(
            process.env.GREDICE_GARDEN_OPERATIONS_GO_ORIGIN ?? '',
        );
        if (
            origin?.protocol === 'http:' &&
            loopbackHosts.has(origin.hostname) &&
            !origin.username &&
            !origin.password &&
            origin.pathname === '/' &&
            !origin.search &&
            !origin.hash
        ) {
            return origin.origin;
        }
    }
}

function getPreviewOidcToken() {
    try {
        return getVercelOidcTokenSync();
    } catch {
        return undefined;
    }
}

async function tryNativeSummaries(
    origin: string,
    secret: string,
    accountId: string,
    gardenId: number,
    cancellation: AbortSignal,
) {
    try {
        const signal = AbortSignal.any([
            cancellation,
            AbortSignal.timeout(nativeBudgetMs),
        ]);
        const headers = new Headers({
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
        });
        const preview = process.env.VERCEL_ENV === 'preview';
        const oidc = preview ? getPreviewOidcToken() : undefined;
        const bypass = preview
            ? process.env.VERCEL_AUTOMATION_BYPASS_SECRET
            : undefined;
        if (oidc) headers.set('x-vercel-trusted-oidc-idp-token', oidc);
        else if (bypass) headers.set('x-vercel-protection-bypass', bypass);

        const url = new URL(path, origin);
        const init = {
            method: 'POST',
            body: JSON.stringify({ accountId, gardenId }),
            headers,
            cache: 'no-store',
            redirect: 'error',
            signal,
        } satisfies RequestInit;
        let response = await fetch(url, init);
        if (
            oidc &&
            bypass &&
            (response.status === 401 || response.status === 403)
        ) {
            await response.body?.cancel();
            headers.delete('x-vercel-trusted-oidc-idp-token');
            headers.set('x-vercel-protection-bypass', bypass);
            response = await fetch(url, init);
        }
        if (
            !response.ok ||
            response.headers.get('x-gredice-garden-operations') !== 'scene-v1'
        ) {
            await response.body?.cancel();
            return undefined;
        }
        const parsed = summaries.safeParse(await response.json());
        if (parsed.success) {
            return parsed.data.map((item) => ({
                ...item,
                scheduledDate: item.scheduledDate,
                completedAt: item.completedAt,
            }));
        }
    } catch (error) {
        if (!cancellation.aborted) {
            console.warn('Native garden operation summaries unavailable', {
                errorName: error instanceof Error ? error.name : 'UnknownError',
            });
        }
    }
    return undefined;
}

export async function readPublicGardenOperationSummaries(
    accountId: string,
    gardenId: number,
) {
    const start = performance.now();
    const timed = (
        items: Awaited<
            ReturnType<typeof getAppliedRaisedBedOperationSummariesForGarden>
        >,
        reader: 'Go' | 'TypeScript',
    ) => ({
        items,
        serverTiming: `garden-operations;dur=${(performance.now() - start).toFixed(1)};desc=${reader}`,
    });
    const readFallback = async () =>
        timed(
            await getAppliedRaisedBedOperationSummariesForGarden(
                accountId,
                gardenId,
            ),
            'TypeScript',
        );

    const origin = getWorkerOrigin();
    const secret = process.env.GREDICE_GARDEN_OPERATIONS_GO_SECRET;
    if (!origin || !secret || secret.length < 32) return readFallback();

    const cancellation = new AbortController();
    const worker = tryNativeSummaries(
        origin,
        secret,
        accountId,
        gardenId,
        cancellation.signal,
    ).then((items) => (items === undefined ? undefined : timed(items, 'Go')));
    const headStart = Promise.withResolvers<undefined>();
    const timer = setTimeout(headStart.resolve, fallbackDelayMs, undefined);
    try {
        const native = await Promise.race([worker, headStart.promise]);
        if (native !== undefined) return native;

        const fallback = readFallback();
        return await Promise.race([
            worker.then((result) => result ?? fallback),
            fallback.catch(async (error: unknown) => {
                // A failed fallback can still be rescued by a valid worker response.
                const result = await worker;
                if (result !== undefined) return result;
                throw error;
            }),
        ]);
    } finally {
        clearTimeout(timer);
        cancellation.abort();
    }
}
