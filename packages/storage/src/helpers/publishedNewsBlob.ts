import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { publicReadDatabaseIdentity } from '../cache/publicReadCache';
import { redisFailFastClient } from '../cache/redisCache';
import { newsArticleKind } from '../cmsNewsRevalidation';
import { azureStorageToken } from './azureStorageToken';

const container =
    'https://grediceprices.blob.core.windows.net/published-news/v1';
const maxBytes = 2 * 1024 * 1024;
const generationMs = 28 * 86_400_000;

const date = z.iso.datetime().transform((value) => new Date(value));
const card = z.strictObject({
    id: z.int32().positive(),
    slug: z.string(),
    contentKind: z.enum(['blog', 'changelog']),
    publishedAt: date,
    title: z.string(),
    category: z.string().nullable(),
    tags: z.array(z.string()),
    metaDescription: z.string().nullable(),
    metaImageUrl: z.string().nullable(),
    metaImagePoiX: z.int32().nullable(),
    metaImagePoiY: z.int32().nullable(),
    content: z.string().nullable(),
});
function published(row: z.output<typeof card>) {
    return (
        newsArticleKind(row.slug) === row.contentKind &&
        row.publishedAt.getTime() <= Date.now()
    );
}
export const newsArchiveBlob = z.strictObject({
    pages: z
        .array(
            card
                .extend({ articleVersion: z.string().regex(/^[a-f0-9]{64}$/u) })
                .refine(published),
        )
        .max(4096),
    // A scheduled publication changes the archive without a write fence.
    // Leave those lists in the existing time-aware Redis cache only.
    nextPublication: z.null(),
});
export const newsArticleBlob = card
    .extend({
        updatedAt: date,
        metaTitle: z.string().nullable(),
        seoImageUrl: z.string().nullable(),
        canonicalPath: z.string().nullable(),
        noIndex: z.boolean(),
    })
    .refine(published);

function sha256(text: string) {
    return createHash('sha256').update(text).digest('hex');
}

// Match publicReadCache's primary-only probe for the single cms_pages
// dependency. Payload eviction must not lose the revision, and either
// witness can be the only one that observed a committed mutation.
const probe = `
redis.call('HSETNX', KEYS[1], 'format', '1')
local v = redis.call('HMGET', KEYS[1], 'epoch', 'pending:cms_pages', 'rev:cms_pages')
if not v[1] or v[2] then return {} end
return {v[1], v[3] or '-'}
`;

async function currentRevision(database: string) {
    const control = `public-read:v2:{${database}}`;
    try {
        const [main, witness] = await Promise.all(
            (['gredice', 'plants'] as const).map((name) =>
                redisFailFastClient(name, { timeoutMs: 2000 })?.eval<
                    [],
                    string[]
                >(probe, [control], []),
            ),
        );
        if (!main?.[0] || main[0] !== witness?.[0] || !main[1] || !witness[1])
            return;
        return sha256(JSON.stringify([database, main, witness]));
    } catch {
        return;
    }
}

async function readBody(response: Response, key: string) {
    const size = Number(response.headers.get('content-length'));
    if (
        response.status !== 200 ||
        !Number.isSafeInteger(size) ||
        size <= 0 ||
        size > maxBytes ||
        response.headers.has('content-encoding') ||
        !response.body
    ) {
        await response.body?.cancel();
        throw new Error('Invalid News blob');
    }
    const reader = response.body.getReader();
    const bytes = Buffer.alloc(size);
    let offset = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.length > size) {
            await reader.cancel();
            throw new Error('Oversized News blob');
        }
        bytes.set(value, offset);
        offset += value.length;
    }
    const body = bytes.toString('utf8');
    if (
        offset !== size ||
        sha256(key + body) !== response.headers.get('x-ms-meta-sha256')
    )
        throw new Error('News blob integrity check failed');
    return JSON.parse(body);
}

/** One bounded Azure budget shared by the archive and article on a foreground miss. */
export async function publishedNewsBlobs() {
    const client = process.env.NEWS_AZURE_CLIENT_ID;
    const tenant = process.env.NEWS_AZURE_TENANT_ID;
    if (process.env.VERCEL_ENV !== 'production' || !client || !tenant) return;
    const database = publicReadDatabaseIdentity();
    if (!database) return;
    const revision = await currentRevision(database);
    if (!revision) return;
    const generation = Math.floor(Date.now() / generationMs);
    const signal = AbortSignal.timeout(2500);
    let failed = false;

    async function request(key: string, body?: string) {
        const headers = new Headers({
            authorization: `Bearer ${await azureStorageToken(client, tenant, signal)}`,
            'x-ms-version': '2023-11-03',
            'x-ms-date': new Date().toUTCString(),
        });
        if (body) {
            headers.set('if-none-match', '*');
            headers.set('content-type', 'application/json');
            headers.set('x-ms-blob-type', 'BlockBlob');
            headers.set('x-ms-meta-sha256', sha256(key + body));
        }
        return fetch(`${container}/${key}.json`, {
            method: body ? 'PUT' : 'GET',
            headers,
            body,
            signal,
            cache: 'no-store',
            redirect: 'error',
        });
    }

    const archive = `${generation}/archive/${revision}`;
    function context(key: string) {
        return { kind: key === archive ? 'archive' : 'article' };
    }
    return {
        archive,
        article(slug: string, version: string) {
            return `${generation}/article/${sha256(JSON.stringify([database, slug, version]))}`;
        },
        async current() {
            return (
                generation === Math.floor(Date.now() / generationMs) &&
                (await currentRevision(database)) === revision
            );
        },
        async read<T>(key: string, schema: z.ZodType<T>) {
            if (failed || signal.aborted) return;
            try {
                const response = await request(key);
                if (response.status === 404) {
                    await response.body?.cancel();
                    return;
                }
                const saved = schema.parse(await readBody(response, key));
                console.info('Verified published News blob', context(key));
                return saved;
            } catch {
                failed = true;
                console.warn('Published News blob unavailable', {
                    operation: 'read',
                });
                return;
            }
        },
        async store(key: string, schema: z.ZodType, value: unknown) {
            if (failed || signal.aborted) return;
            try {
                const body = JSON.stringify(value);
                if (
                    Buffer.byteLength(body) > maxBytes ||
                    !schema.safeParse(JSON.parse(body)).success
                )
                    return;
                const response = await request(key, body);
                await response.body?.cancel();
                // Another reader may have created this generation first.
                if (response.status === 201)
                    console.info('Created published News blob', context(key));
                else if (response.status !== 412 && response.status !== 409)
                    throw new Error('News blob create failed');
            } catch {
                failed = true;
                console.warn('Published News blob unavailable', {
                    operation: 'create',
                });
            }
        },
    };
}
