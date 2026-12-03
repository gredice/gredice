import { getAppliedRaisedBedOperationSummariesForGarden } from '@gredice/storage';
import { getVercelOidcToken } from '@vercel/functions/oidc';
import { z } from 'zod';

const path = '/api/internal/garden/operation-summaries';
// Keep the read responsive when a cold remote worker queues before startup.
const nativeBudgetMs = 200;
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

async function tryNativeSummaries(accountId: string, gardenId: number) {
    const secret = process.env.GREDICE_GARDEN_OPERATIONS_GO_SECRET;
    const origin = getWorkerOrigin();
    if (!origin || !secret || secret.length < 32) return undefined;

    try {
        const headers = new Headers({
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
        });
        const preview = process.env.VERCEL_ENV === 'preview';
        const oidc = preview
            ? await getVercelOidcToken().catch(() => undefined)
            : undefined;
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
            signal: AbortSignal.timeout(nativeBudgetMs),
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
        console.warn('Native garden operation summaries unavailable', {
            errorName: error instanceof Error ? error.name : 'UnknownError',
        });
    }
    return undefined;
}

export async function readPublicGardenOperationSummaries(
    accountId: string,
    gardenId: number,
) {
    const start = performance.now();
    const native = await tryNativeSummaries(accountId, gardenId);
    if (native !== undefined) {
        return {
            items: native,
            serverTiming: `garden-operations;dur=${(performance.now() - start).toFixed(1)};desc=Go`,
        };
    }
    const items = await getAppliedRaisedBedOperationSummariesForGarden(
        accountId,
        gardenId,
    );
    return {
        items,
        serverTiming: `garden-operations;dur=${(performance.now() - start).toFixed(1)};desc=TypeScript`,
    };
}
