import {
    type PublicReadCacheObservation,
    publicReadCached,
} from '../cache/publicReadCache';
import 'server-only';
import { adviceMonth, adviceTopic } from '@gredice/js/advice';
import { cursorCodec, cursorPage } from '@gredice/js/pagination';
import { slugify } from '@gredice/js/slug';
import {
    and,
    count,
    desc,
    eq,
    gt,
    isNotNull,
    lt,
    lte,
    ne,
    sql,
} from 'drizzle-orm';
import { z } from 'zod';
import {
    cmsPageRevisions,
    cmsPages,
    type InsertCmsPage,
    type InsertCmsPageRevision,
    type SelectCmsPage,
    storage,
} from '..';
import {
    bustCached,
    cacheKeys,
    directoriesCached,
} from '../cache/directoriesCached';
import type { WarmPublicContent } from '../cache/publicContentWarmup';
import { newsArticleKind } from '../cmsNewsRevalidation';
import { normalizeCmsPageContent as normalizeCmsPageContentPayload } from '../cmsPageContent';
import {
    newsArchiveBlob,
    newsArticleBlob,
    publishedNewsBlobs,
} from '../helpers/publishedNewsBlob';
import { changesNothing, matchesVersion, nextVersion } from './recordVersion';

export type CmsPageState = 'draft' | 'in-review' | 'published';
export const cmsPageContentKinds = ['page', 'blog', 'changelog'] as const;
export type CmsPageContentKind = (typeof cmsPageContentKinds)[number];
export type CmsNewsContentKind = Exclude<CmsPageContentKind, 'page'>;

export type CreateCmsPageInput = {
    slug: string;
    title: string;
    content?: string | null;
    contentKind?: CmsPageContentKind | null;
    category?: string | null;
    tags?: string[] | null;
    state?: CmsPageState;
    metaTitle?: string | null;
    metaDescription?: string | null;
    metaImageUrl?: string | null;
    metaImagePoiX?: number | null;
    metaImagePoiY?: number | null;
    seoImageUrl?: string | null;
    canonicalPath?: string | null;
    noIndex?: boolean;
    publishedAt?: Date | string | null;
};

export type UpdateCmsPageInput = Partial<CreateCmsPageInput> & {
    id: number;
    /** The version the caller loaded. A newer page is then left alone. */
    expectedUpdatedAt?: Date;
    /** The status the caller's editor shows. Only compared, never written. */
    expectedState?: CmsPageState;
};
type CmsActor = { id?: string; name?: string };

export type GetCmsPagesOptions = {
    state?: CmsPageState;
    includeDeleted?: boolean;
};

export type GetPublishedCmsNewsPagesOptions = {
    contentKind?: CmsNewsContentKind;
    category?: string | null;
    tag?: string | null;
    publishedAfter?: Date | null;
    limit?: number;
};

export function isCmsPageState(value: string): value is CmsPageState {
    return value === 'draft' || value === 'in-review' || value === 'published';
}

export function isCmsPageContentKind(
    value: string,
): value is CmsPageContentKind {
    return cmsPageContentKinds.includes(value as CmsPageContentKind);
}

const reservedCmsPageFirstSegments = new Set([
    '.well-known',
    '_next',
    'about',
    'admin',
    'api',
    'biljke',
    'bolesti',
    'blokovi',
    'cesta-pitanja',
    'checkout',
    'cjenik',
    'contact',
    'debug',
    'development',
    'docs',
    'dostava',
    'kontakt',
    'kalendar-sjetve',
    'korisnici',
    'postignuca',
    'legalno',
    'logout',
    'manifest.json',
    'novosti',
    'o-nama',
    'odjava',
    'outlet',
    'podignuta-gredica',
    'povrati-i-povrat-novca',
    'pozdrav',
    'preporuke',
    'prijava',
    'privacy',
    'racun',
    'radnje',
    'recepti',
    'savjeti',
    'robots.txt',
    'schedule',
    'stetnici',
    'sjetva',
    'suncokreti',
    'iskustvo-i-razine',
    'vodic-za-prvu-gredicu',
    'vrtovi',
]);

function optionalText(value: string | null | undefined) {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
}

function optionalImagePoiCoordinate(
    value: number | null | undefined,
    label: string,
) {
    if (value === null || value === undefined) {
        return null;
    }

    if (!Number.isInteger(value) || value < 0 || value > 100) {
        throw new Error(`${label} must be an integer from 0 to 100.`);
    }

    return value;
}

function optionalTaxonomyText(value: string | null | undefined) {
    return optionalText(value)?.replace(/\s+/g, ' ') ?? null;
}

function normalizeCmsPageContentKind(
    value: CmsPageContentKind | string | null | undefined,
) {
    return value && isCmsPageContentKind(value) ? value : 'page';
}

function normalizeCmsPageTags(value: string[] | null | undefined) {
    if (!value?.length) {
        return [];
    }

    const seen = new Set<string>();
    const normalizedTags: string[] = [];
    for (const tag of value) {
        const normalized = optionalTaxonomyText(tag);
        if (!normalized) {
            continue;
        }

        const key = normalized.toLocaleLowerCase('hr-HR');
        if (seen.has(key)) {
            continue;
        }

        seen.add(key);
        normalizedTags.push(normalized);
    }

    return normalizedTags;
}

function lowerTaxonomyValue(value: string | null | undefined) {
    return optionalTaxonomyText(value)?.toLocaleLowerCase('hr-HR') ?? null;
}

function boundedOptionalText(
    value: string | null | undefined,
    fieldLabel: string,
    maxLength: number,
) {
    const normalized = optionalText(value);
    if (normalized && normalized.length > maxLength) {
        throw new Error(
            `${fieldLabel} must be at most ${maxLength} characters.`,
        );
    }
    return normalized;
}

function requiredText(value: string, fieldLabel: string) {
    const trimmed = value.trim();
    if (!trimmed) {
        throw new Error(`${fieldLabel} is required.`);
    }
    return trimmed;
}

const timeZonePattern = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function optionalDate(
    value: Date | string | null | undefined,
    fieldLabel: string,
) {
    if (value === null || value === undefined) {
        return null;
    }

    let date: Date;
    if (value instanceof Date) {
        date = value;
    } else {
        const normalized = optionalText(value);
        if (!normalized) {
            return null;
        }
        // The server would read text without a zone in its own zone.
        date = new Date(
            timeZonePattern.test(normalized) ? normalized : Number.NaN,
        );
    }

    if (Number.isNaN(date.getTime())) {
        throw new Error(`${fieldLabel} must be a valid date with a time zone.`);
    }

    return date;
}

function resolveSlugSegments(value: string) {
    return value
        .trim()
        .split('/')
        .map((segment) => slugify(segment))
        .filter((segment) => segment.length > 0);
}

export function normalizeCmsPageSlug(value: string) {
    return resolveSlugSegments(value).join('/');
}

function cmsNewsSlugValidationError(
    normalizedSlug: string,
    contentKind: CmsPageContentKind,
) {
    const segments = normalizedSlug.split('/').filter(Boolean);

    if (contentKind === 'blog') {
        if (segments[0] !== 'novosti' || segments.length < 2) {
            return 'Blog page slug must use /novosti/<slug>.';
        }

        if (segments[1] === 'sto-je-novo') {
            return 'Blog page slug conflicts with the changelog route: /novosti/sto-je-novo.';
        }
    }

    if (contentKind === 'changelog') {
        if (
            segments[0] !== 'novosti' ||
            segments[1] !== 'sto-je-novo' ||
            segments.length < 3
        ) {
            return 'Changelog page slug must use /novosti/sto-je-novo/<slug>.';
        }
    }

    return null;
}

export function getCmsPageSlugValidationError(
    slug: string,
    options: { contentKind?: CmsPageContentKind | string | null } = {},
) {
    const normalizedSlug = normalizeCmsPageSlug(slug);
    if (!normalizedSlug) {
        return 'Page slug is required.';
    }

    const contentKind = normalizeCmsPageContentKind(options.contentKind);
    const newsSlugError = cmsNewsSlugValidationError(
        normalizedSlug,
        contentKind,
    );
    if (newsSlugError) {
        return newsSlugError;
    }

    const firstSegment = normalizedSlug.split('/')[0];
    if (
        contentKind === 'page' &&
        firstSegment &&
        reservedCmsPageFirstSegments.has(firstSegment.toLowerCase())
    ) {
        return `Page slug conflicts with a reserved route: /${firstSegment}.`;
    }

    return null;
}

async function assertCmsPageSlugIsValid(
    slug: string,
    pageId?: number,
    contentKind?: CmsPageContentKind | string | null,
) {
    const validationError = getCmsPageSlugValidationError(slug, {
        contentKind,
    });
    if (validationError) {
        throw new Error(validationError);
    }

    const existing = await storage().query.cmsPages.findFirst({
        where: pageId
            ? and(
                  eq(cmsPages.slug, slug),
                  eq(cmsPages.isDeleted, false),
                  ne(cmsPages.id, pageId),
              )
            : and(eq(cmsPages.slug, slug), eq(cmsPages.isDeleted, false)),
    });

    if (existing) {
        throw new Error(`Page slug already exists: /${slug}.`);
    }
}

function pageInsertValues(input: CreateCmsPageInput): InsertCmsPage {
    const state = input.state ?? 'draft';
    const title = requiredText(input.title, 'Page title');
    const contentKind = normalizeCmsPageContentKind(input.contentKind);
    const publishedAt = optionalDate(input.publishedAt, 'Published date');

    const values: InsertCmsPage = {
        slug: normalizeCmsPageSlug(input.slug),
        title,
        content: normalizeCmsPageContent(input.content),
        contentKind,
        category: optionalTaxonomyText(input.category),
        tags: normalizeCmsPageTags(input.tags),
        state,
        publishedAt:
            state === 'published' ? (publishedAt ?? new Date()) : publishedAt,
        metaTitle: optionalText(input.metaTitle),
        metaDescription: boundedOptionalText(
            input.metaDescription,
            'Meta description',
            160,
        ),
        metaImageUrl: optionalText(input.metaImageUrl),
        metaImagePoiX: optionalImagePoiCoordinate(
            input.metaImagePoiX,
            'Cover image POI X',
        ),
        metaImagePoiY: optionalImagePoiCoordinate(
            input.metaImagePoiY,
            'Cover image POI Y',
        ),
        seoImageUrl: optionalText(input.seoImageUrl),
        canonicalPath: optionalText(input.canonicalPath),
        noIndex: input.noIndex ?? false,
    };

    if (state === 'in-review' || state === 'published') {
        assertCmsPagePublishReadiness(values);
    }

    return values;
}

const normalizeCmsPageContent = normalizeCmsPageContentPayload;

function normalizeCmsPageContentForUpdate(
    content: string | null | undefined,
    existingContent: string | null | undefined,
) {
    const normalized = optionalText(content);
    const normalizedExisting = optionalText(existingContent);

    if (normalized === normalizedExisting) {
        return normalizedExisting;
    }

    return normalizeCmsPageContent(content);
}

function assertCmsPagePublishReadiness(input: {
    slug: string;
    contentKind?: string | null;
    content?: string | null;
    category?: string | null;
    metaTitle?: string | null;
    metaDescription?: string | null;
}) {
    const issues: string[] = [];
    const contentKind = normalizeCmsPageContentKind(input.contentKind);

    const slugError = getCmsPageSlugValidationError(input.slug, {
        contentKind,
    });
    if (slugError) {
        issues.push(slugError);
    }

    if (!input.content) {
        issues.push('Page content is required before publishing.');
    }

    if (!input.metaTitle) {
        issues.push('Meta title is required before publishing.');
    }

    if (!input.metaDescription) {
        issues.push('Meta description is required before publishing.');
    }

    if (contentKind === 'blog' && !input.category) {
        issues.push('Blog category is required before publishing.');
    }

    if (issues.length > 0) {
        throw new Error(
            `Page is not ready for publishing. ${issues.join(' ')}`,
        );
    }
}

export async function getCmsPages(options: GetCmsPagesOptions = {}) {
    const where = options.includeDeleted
        ? options.state
            ? eq(cmsPages.state, options.state)
            : undefined
        : options.state
          ? and(
                eq(cmsPages.isDeleted, false),
                eq(cmsPages.state, options.state),
            )
          : eq(cmsPages.isDeleted, false);

    const query = async () => {
        const baseQuery = storage()
            .select()
            .from(cmsPages)
            .orderBy(desc(cmsPages.updatedAt), desc(cmsPages.id));

        return where ? baseQuery.where(where) : baseQuery;
    };

    if (options.includeDeleted) {
        return query();
    }

    const stateKey = options.state ?? 'all';
    const readDirectoryCache = () =>
        directoriesCached(cacheKeys.cmsPagesList(stateKey), query, 300);
    if (stateKey === 'published') {
        return publicReadCached(
            cacheKeys.cmsPagesList(stateKey),
            query,
            ['cms_pages'],
            86_400,
            readDirectoryCache,
        );
    }
    return readDirectoryCache();
}

// Keep the public list and detail payloads independent of new CMS columns.
// Bump cms:published-page:v1 when changing the shared detail contract.
function publishedCmsPageColumns() {
    return {
        id: cmsPages.id,
        slug: cmsPages.slug,
        title: cmsPages.title,
        contentKind: cmsPages.contentKind,
        category: cmsPages.category,
        tags: cmsPages.tags,
        state: cmsPages.state,
        publishedAt: cmsPages.publishedAt,
        metaTitle: cmsPages.metaTitle,
        metaDescription: cmsPages.metaDescription,
        metaImageUrl: cmsPages.metaImageUrl,
        metaImagePoiX: cmsPages.metaImagePoiX,
        metaImagePoiY: cmsPages.metaImagePoiY,
        seoImageUrl: cmsPages.seoImageUrl,
        canonicalPath: cmsPages.canonicalPath,
        noIndex: cmsPages.noIndex,
        updatedAt: cmsPages.updatedAt,
    };
}

// A scheduled row can enter a page without a write. Apply the cutoff before
// pagination, and use the same instant to find when the cached page expires.
async function cachedPublishedCmsList<T>(
    key: string,
    read: (now: Date) => Promise<T[]>,
) {
    const maxCutoffs = 128;
    const result = await publicReadCached(
        `cms:due-list:v1:${key}`,
        async () => {
            const now = new Date();
            const [rows, scheduled] = await Promise.all([
                read(now),
                storage()
                    .selectDistinct({ date: cmsPages.publishedAt })
                    .from(cmsPages)
                    .where(
                        and(
                            publishedCmsPageFilter(),
                            gt(cmsPages.publishedAt, now),
                        ),
                    )
                    .orderBy(cmsPages.publishedAt)
                    .limit(maxCutoffs + 1),
            ]);
            return {
                rows,
                cutoffs: scheduled.flatMap(({ date }) =>
                    date ? [date.getTime()] : [],
                ),
            };
        },
        ['cms_pages'],
        86_400,
        async () => ({ rows: await read(new Date()), cutoffs: [] }),
    );
    // After publication, the latest elapsed cutoff selects a revision-checked
    // replacement. Never reuse an incomplete schedule past its overflow marker.
    const now = new Date();
    const cutoff = result.cutoffs.findLastIndex(
        (time) => time <= now.getTime(),
    );
    if (cutoff < 0) return result.rows;
    if (cutoff >= maxCutoffs) return read(now);
    return publicReadCached(
        `cms:due-list:v1:after:${result.cutoffs[cutoff]}:${key}`,
        () => read(now),
        ['cms_pages'],
    );
}

/** Shared by the advice hub and related reading. Do not fetch bodies or the changelog archive. */
export async function getPublishedAdviceGuides() {
    const rows = await cachedPublishedCmsList('guide-sources-v1', async (now) =>
        storage()
            .select({
                slug: cmsPages.slug,
                title: cmsPages.title,
                category: cmsPages.category,
                tags: cmsPages.tags,
                contentKind: cmsPages.contentKind,
                canonicalPath: cmsPages.canonicalPath,
                noIndex: cmsPages.noIndex,
            })
            .from(cmsPages)
            .where(
                and(
                    publishedCmsPageFilter(),
                    lte(cmsPages.publishedAt, now),
                    sql`(${cmsPages.contentKind} = 'blog' or (${cmsPages.contentKind} = 'page' and ${cmsPages.slug} = 'planovi-sadnje'))`,
                ),
            )
            .orderBy(desc(cmsPages.publishedAt), desc(cmsPages.id)),
    );
    return rows.flatMap((page) => {
        if (
            page.contentKind === 'blog' &&
            newsArticleKind(page.slug) !== 'blog'
        )
            return [];
        const topic = adviceTopic(page);
        return topic && page.title.trim()
            ? [
                  {
                      slug: page.slug,
                      title: page.title,
                      topic,
                      month: topic === 'season' ? adviceMonth(page.tags) : null,
                  },
              ]
            : [];
    });
}

export function listPublishedCmsPages(page: {
    beforeId?: number;
    limit: number;
}) {
    return cachedPublishedCmsList(
        JSON.stringify(['cms-published-page', page.beforeId, page.limit]),
        async (now) =>
            storage()
                .select(publishedCmsPageColumns())
                .from(cmsPages)
                .where(
                    and(
                        sql`${cmsPages.isDeleted} = false`,
                        sql`${cmsPages.state} = 'published'`,
                        lte(cmsPages.publishedAt, now),
                        page.beforeId === undefined
                            ? undefined
                            : lt(cmsPages.id, page.beforeId),
                    ),
                )
                .orderBy(desc(cmsPages.id))
                .limit(page.limit),
    );
}

export async function getCmsPagesReadyForReviewCount() {
    const result = await storage()
        .select({ count: count() })
        .from(cmsPages)
        .where(
            and(eq(cmsPages.isDeleted, false), eq(cmsPages.state, 'in-review')),
        );

    return result[0]?.count ?? 0;
}

function newsPagePublicWhere(options: GetPublishedCmsNewsPagesOptions = {}) {
    const filters = [
        eq(cmsPages.isDeleted, false),
        eq(cmsPages.state, 'published'),
    ];
    const category = lowerTaxonomyValue(options.category);
    const tag = lowerTaxonomyValue(options.tag);

    if (options.contentKind) {
        filters.push(eq(cmsPages.contentKind, options.contentKind));
    } else {
        filters.push(ne(cmsPages.contentKind, 'page'));
    }

    if (options.publishedAfter) {
        filters.push(gt(cmsPages.publishedAt, options.publishedAfter));
    }

    if (category) {
        filters.push(sql`lower(${cmsPages.category}) = ${category}`);
    }

    if (tag) {
        filters.push(sql`exists (
            select 1
            from unnest(${cmsPages.tags}) as cms_page_tag(value)
            where lower(cms_page_tag.value) = ${tag}
        )`);
    }

    return and(...filters);
}

export async function getPublishedCmsNewsPages(
    options: GetPublishedCmsNewsPagesOptions = {},
) {
    const limit = Math.max(1, Math.min(options.limit ?? 100, 100));
    const rows = await storage()
        .select()
        .from(cmsPages)
        .where(
            and(
                newsPagePublicWhere(options),
                lte(cmsPages.publishedAt, new Date()),
            ),
        )
        .orderBy(desc(cmsPages.publishedAt), desc(cmsPages.id))
        .limit(limit);

    return rows;
}

export async function getPublishedCmsNewsPageOfResults(
    options: GetPublishedCmsNewsPagesOptions & {
        cursor?: string;
        limit: number;
    },
) {
    const codec = cursorCodec(
        JSON.stringify([
            'cms-news',
            options.contentKind ?? null,
            lowerTaxonomyValue(options.category),
            lowerTaxonomyValue(options.tag),
            options.publishedAfter?.toISOString() ?? null,
        ]),
        z.object({
            publishedAt: z.iso.datetime(),
            id: z.number().int().positive(),
        }),
    );
    const boundary =
        options.cursor === undefined ? undefined : codec.decode(options.cursor);
    const rows = await cachedPublishedCmsList(
        JSON.stringify([
            'cms-news-page',
            options.contentKind,
            lowerTaxonomyValue(options.category),
            lowerTaxonomyValue(options.tag),
            options.publishedAfter?.toISOString(),
            boundary,
            options.limit,
        ]),
        async (now) =>
            storage()
                .select({
                    ...publishedCmsPageColumns(),
                    content: cmsPages.content,
                    cursorTimestamp: sql<string>`to_char(${cmsPages.publishedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
                })
                .from(cmsPages)
                .where(
                    and(
                        newsPagePublicWhere(options),
                        lte(cmsPages.publishedAt, now),
                        boundary
                            ? sql`(${cmsPages.publishedAt}, ${cmsPages.id}) < (${boundary.publishedAt}::timestamp, ${boundary.id})`
                            : undefined,
                    ),
                )
                .orderBy(desc(cmsPages.publishedAt), desc(cmsPages.id))
                .limit(options.limit + 1),
    );
    const page = cursorPage(rows, options.limit, (row) =>
        codec.encode({ publishedAt: row.cursorTimestamp, id: row.id }),
    );
    return {
        items: page.items.map(({ cursorTimestamp, ...row }) => row),
        nextCursor: page.nextCursor,
    };
}

// Explicit public projection. Keep editorial fields and revision data out of Redis.
// Resolve the schema after module initialization for consumers of the storage barrel.
function newsCardColumns() {
    return {
        id: cmsPages.id,
        slug: cmsPages.slug,
        title: cmsPages.title,
        contentKind: cmsPages.contentKind,
        category: cmsPages.category,
        tags: cmsPages.tags,
        publishedAt: cmsPages.publishedAt,
        metaDescription: cmsPages.metaDescription,
        metaImageUrl: cmsPages.metaImageUrl,
        metaImagePoiX: cmsPages.metaImagePoiX,
        metaImagePoiY: cmsPages.metaImagePoiY,
    };
}

const newsListKey = 'cms:news-list:v2';
type NewsBlobs = Awaited<ReturnType<typeof publishedNewsBlobs>>;

function newsCardQuery() {
    return storage()
        .select({
            ...newsCardColumns(),
            // Bind the detail to this exact public row even when two edits
            // share updatedAt. Only the digest travels with the card.
            articleVersion: sql<string>`encode(sha256(convert_to(row_to_json(${cmsPages})::text, 'UTF8')), 'hex')`,
            // Only legacy cards without descriptions need a body for the excerpt.
            content: sql<
                string | null
            >`case when nullif(${cmsPages.metaDescription}, '') is null then ${cmsPages.content} end`,
        })
        .from(cmsPages)
        .where(and(newsPagePublicWhere(), isNotNull(cmsPages.publishedAt)))
        .orderBy(desc(cmsPages.publishedAt), desc(cmsPages.id));
}

function newsCards(rows: Awaited<ReturnType<typeof newsCardQuery>>) {
    const now = Date.now();
    let nextPublication: number | null = null;
    const pages = rows.filter((row) => {
        if (!row.publishedAt || newsArticleKind(row.slug) !== row.contentKind)
            return false;
        const time = row.publishedAt.getTime();
        if (time <= now) return true;
        nextPublication = time;
        return false;
    });
    return { pages, nextPublication };
}

async function readNewsCards() {
    return newsCards(await newsCardQuery());
}

async function publishedNewsIndex(session?: NewsBlobs) {
    const lookup: PublicReadCacheObservation = { outcome: 'fallback' };
    const load = async () => {
        if (lookup.outcome !== 'miss') return readNewsCards();
        const blobs = session ?? (await publishedNewsBlobs());
        if (!blobs) return readNewsCards();

        const saved = await blobs.read(blobs.archive, newsArchiveBlob);
        if (saved) return (await blobs.current()) ? saved : readNewsCards();

        const result = await readNewsCards();
        // An overlapping write retires this archive key permanently. Verify
        // again after the network round trip before returning a snapshot.
        if (result.nextPublication === null)
            await blobs.store(blobs.archive, newsArchiveBlob, result);
        return (await blobs.current()) ? result : readNewsCards();
    };
    return publicReadCached(
        newsListKey,
        load,
        ['cms_pages'],
        86_400,
        readNewsCards,
        lookup,
    );
}

function publicationDue(index: Awaited<ReturnType<typeof publishedNewsIndex>>) {
    return (
        index.nextPublication !== null && index.nextPublication <= Date.now()
    );
}

export async function getPublishedCmsNewsSourcePages() {
    // Time alone can make a future publication visible without a table revision.
    const index = await publishedNewsIndex();
    const { pages } = publicationDue(index) ? await readNewsCards() : index;
    return pages.map(({ articleVersion: _, ...page }) => page);
}

export async function warmPublishedNews(warm: WarmPublicContent) {
    const limit = 512;
    const list = await warm(newsListKey, async () => {
        const rows = await newsCardQuery().limit(limit + 1);
        // Never publish a partial archive under the complete list key.
        return rows.length > limit ? undefined : newsCards(rows);
    }, ['cms_pages']);
    // Leave the time-based live refresh to foreground readers.
    if (!list || publicationDue(list)) return;
    for (const { slug } of list.pages.slice(0, 4)) {
        await publishedNewsArticle(slug, warm);
    }
}

export function getPublishedCmsNewsPageBySlug(slug: string) {
    return publishedNewsArticle(slug);
}

async function publishedNewsArticle(slug: string, warm?: WarmPublicContent) {
    const contentKind = newsArticleKind(slug);
    if (!contentKind) return undefined;
    const readPage = async () => {
        const [page] = await storage()
            .select({
                ...newsCardColumns(),
                content: cmsPages.content,
                updatedAt: cmsPages.updatedAt,
                metaTitle: cmsPages.metaTitle,
                seoImageUrl: cmsPages.seoImageUrl,
                canonicalPath: cmsPages.canonicalPath,
                noIndex: cmsPages.noIndex,
            })
            .from(cmsPages)
            .where(
                and(
                    newsPagePublicWhere({ contentKind }),
                    eq(cmsPages.slug, slug),
                    lte(cmsPages.publishedAt, new Date()),
                ),
            )
            .limit(1);
        return page;
    };
    // Longer valid CMS paths retain tag-only invalidation and live storage reads.
    if (slug.length > 200) return warm ? undefined : readPage();
    const key = `cms:news-article:v1:${slug}`;
    // Maintenance already has a published candidate. The exact query still
    // checks visibility and avoids any live slug-index fallback.
    if (warm) return warm(key, readPage, ['cms_pages']);
    const lookup: PublicReadCacheObservation = { outcome: 'fallback' };
    return publicReadCached(
        key,
        async () => {
            // A missing witness should cost just the direct article query.
            if (lookup.outcome !== 'miss') return readPage();
            const blobs = await publishedNewsBlobs();
            if (blobs) {
                // A verified, complete archive admits only current articles.
                // Unknown slugs cannot trigger per-slug blob reads or writes.
                const index = await publishedNewsIndex(blobs);
                if (publicationDue(index)) return readPage();
                const card = index.pages.find((item) => item.slug === slug);
                if (!card) return undefined;
                const article = blobs.article(slug, card.articleVersion);
                const saved = await blobs.read(article, newsArticleBlob);
                if (saved?.slug === slug && saved.id === card.id)
                    return (await blobs.current()) ? saved : readPage();

                const page = await readPage();
                if (!page || page.id !== card.id) return page;
                // Check before writing under the card's digest and again
                // after a slow create, which can overlap an unpublish.
                if (!(await blobs.current())) return readPage();
                await blobs.store(article, newsArticleBlob, page);
                return (await blobs.current()) ? page : readPage();
            }
            const slugs = await publicReadCached(
                'cms:published-slugs:v1',
                readPublishedCmsSlugs,
                ['cms_pages'],
            );
            if (Array.isArray(slugs) && !slugs.includes(slug)) return undefined;
            return readPage();
        },
        ['cms_pages'],
        86_400,
        readPage,
        lookup,
    );
}

export function getCmsPage(id: number) {
    return storage().query.cmsPages.findFirst({
        where: and(eq(cmsPages.id, id), eq(cmsPages.isDeleted, false)),
    });
}

export function getCmsPageBySlug(slug: string) {
    const normalizedSlug = normalizeCmsPageSlug(slug);
    return directoriesCached(
        cacheKeys.cmsPageBySlug(normalizedSlug),
        () =>
            storage().query.cmsPages.findFirst({
                where: and(
                    eq(cmsPages.slug, normalizedSlug),
                    eq(cmsPages.isDeleted, false),
                ),
            }),
        300,
    );
}

function publishedCmsPageFilter() {
    return and(
        eq(cmsPages.state, 'published'),
        eq(cmsPages.isDeleted, false),
        isNotNull(cmsPages.publishedAt),
    );
}

const publishedSlugLimit = 4096;

async function readPublishedCmsSlugs() {
    const rows = await storage()
        .select({ slug: cmsPages.slug })
        .from(cmsPages)
        .where(publishedCmsPageFilter())
        .limit(publishedSlugLimit + 1);
    // Cache an overflow marker instead of trusting a partial index or
    // repeatedly trying to fill a payload over the shared cache's 512 KiB cap.
    if (rows.length > publishedSlugLimit) return false;
    const slugs = rows.map((row) => row.slug);
    return Buffer.byteLength(JSON.stringify(slugs)) <= 480 * 1024
        ? slugs
        : false;
}

export function getPublishedCmsPageBySlug(slug: string) {
    const normalizedSlug = normalizeCmsPageSlug(slug);
    const readPage = async () => {
        const [page] = await storage()
            .select({ ...publishedCmsPageColumns(), content: cmsPages.content })
            .from(cmsPages)
            .where(
                and(
                    eq(cmsPages.slug, normalizedSlug),
                    publishedCmsPageFilter(),
                    lte(cmsPages.publishedAt, new Date()),
                ),
            )
            .limit(1);
        return page ?? null;
    };

    // The index includes scheduled slugs. Never cache a null detail, so the
    // publication time can pass without a write or an index refresh.
    const lookup: PublicReadCacheObservation = { outcome: 'fallback' };
    return publicReadCached(
        `cms:published-page:v1:${normalizedSlug}`,
        async () => {
            if (lookup.outcome !== 'miss') return readPage();
            const slugs = await publicReadCached(
                'cms:published-slugs:v1',
                readPublishedCmsSlugs,
                ['cms_pages'],
            );
            if (Array.isArray(slugs) && !slugs.includes(normalizedSlug)) {
                return null;
            }
            return readPage();
        },
        ['cms_pages'],
        86_400,
        readPage,
        lookup,
    );
}

export function cmsPageCacheKeysForSlug(slug: string) {
    const normalizedSlug = normalizeCmsPageSlug(slug);
    return [
        cacheKeys.cmsPageBySlug(normalizedSlug),
        cacheKeys.cmsPagesList('all'),
        cacheKeys.cmsPagesList('draft'),
        cacheKeys.cmsPagesList('in-review'),
        cacheKeys.cmsPagesList('published'),
    ];
}

async function bustCmsPageCaches(slugs: string[]) {
    const keys = new Set<string>();
    for (const slug of slugs) {
        for (const key of cmsPageCacheKeysForSlug(slug)) {
            keys.add(key);
        }
    }

    await Promise.all(Array.from(keys, (key) => bustCached(key)));
}

export async function createCmsPage(
    input: CreateCmsPageInput,
    actor?: CmsActor,
) {
    const values = pageInsertValues(input);
    await assertCmsPageSlugIsValid(values.slug, undefined, values.contentKind);

    const [created] = await storage()
        .insert(cmsPages)
        .values(values)
        .returning({ id: cmsPages.id });

    if (!created) {
        throw new Error('Failed to create CMS page.');
    }
    await storage().insert(cmsPageRevisions).values({
        cmsPageId: created.id,
        action: 'cms_page.created',
        actorId: actor?.id,
        actorName: actor?.name,
        nextSlug: values.slug,
        nextTitle: values.title,
        nextContent: values.content,
        nextContentKind: values.contentKind,
        nextCategory: values.category,
        nextTags: values.tags,
        nextState: values.state,
        nextMetaTitle: values.metaTitle,
        nextMetaDescription: values.metaDescription,
        nextMetaImageUrl: values.metaImageUrl,
        nextMetaImagePoiX: values.metaImagePoiX,
        nextMetaImagePoiY: values.metaImagePoiY,
        nextSeoImageUrl: values.seoImageUrl,
        nextCanonicalPath: values.canonicalPath,
        nextNoIndex: values.noIndex,
        nextPublishedAt: values.publishedAt,
    });

    await bustCmsPageCaches([values.slug]);

    return created.id;
}

/** Returns the saved page, or `null` when somebody changed it meanwhile. */
export async function updateCmsPage(
    input: UpdateCmsPageInput,
    actor?: CmsActor,
) {
    const existing = await getCmsPage(input.id);
    if (!existing) {
        throw new Error(`CMS page with id ${input.id} not found.`);
    }

    const updateData: Partial<InsertCmsPage> = {};

    if (input.slug !== undefined) {
        const slug = normalizeCmsPageSlug(input.slug);
        await assertCmsPageSlugIsValid(
            slug,
            input.id,
            normalizeCmsPageContentKind(
                input.contentKind ?? existing.contentKind,
            ),
        );
        updateData.slug = slug;
    }

    if (input.title !== undefined) {
        updateData.title = requiredText(input.title, 'Page title');
    }

    if (input.content !== undefined) {
        updateData.content = normalizeCmsPageContentForUpdate(
            input.content,
            existing.content,
        );
    }

    if (input.contentKind !== undefined) {
        updateData.contentKind = normalizeCmsPageContentKind(input.contentKind);
        await assertCmsPageSlugIsValid(
            updateData.slug ?? existing.slug,
            input.id,
            updateData.contentKind,
        );
    }

    if (input.category !== undefined) {
        updateData.category = optionalTaxonomyText(input.category);
    }

    if (input.tags !== undefined) {
        updateData.tags = normalizeCmsPageTags(input.tags);
    }

    if (input.metaTitle !== undefined) {
        updateData.metaTitle = optionalText(input.metaTitle);
    }

    if (input.metaDescription !== undefined) {
        updateData.metaDescription = boundedOptionalText(
            input.metaDescription,
            'Meta description',
            160,
        );
    }

    if (input.metaImageUrl !== undefined) {
        updateData.metaImageUrl = optionalText(input.metaImageUrl);
    }

    if (input.metaImagePoiX !== undefined) {
        updateData.metaImagePoiX = optionalImagePoiCoordinate(
            input.metaImagePoiX,
            'Cover image POI X',
        );
    }

    if (input.metaImagePoiY !== undefined) {
        updateData.metaImagePoiY = optionalImagePoiCoordinate(
            input.metaImagePoiY,
            'Cover image POI Y',
        );
    }

    if (input.seoImageUrl !== undefined) {
        updateData.seoImageUrl = optionalText(input.seoImageUrl);
    }

    if (input.canonicalPath !== undefined) {
        updateData.canonicalPath = optionalText(input.canonicalPath);
    }

    if (input.noIndex !== undefined) {
        updateData.noIndex = input.noIndex;
    }

    if (input.publishedAt !== undefined) {
        updateData.publishedAt = optionalDate(
            input.publishedAt,
            'Published date',
        );
    }

    if (input.state !== undefined) {
        updateData.state = input.state;
        const isMarkingReadyForReview =
            input.state === 'in-review' && existing.state !== 'in-review';
        const isPublishing =
            input.state === 'published' && existing.state !== 'published';

        if (isMarkingReadyForReview || isPublishing) {
            assertCmsPagePublishReadiness({
                slug: updateData.slug ?? existing.slug,
                contentKind: updateData.contentKind ?? existing.contentKind,
                content: updateData.content ?? existing.content,
                category: updateData.category ?? existing.category,
                metaTitle: updateData.metaTitle ?? existing.metaTitle,
                metaDescription:
                    updateData.metaDescription ?? existing.metaDescription,
            });
        }

        if (isPublishing) {
            const publishedAt =
                updateData.publishedAt === undefined
                    ? existing.publishedAt
                    : updateData.publishedAt;
            updateData.publishedAt = publishedAt ?? new Date();
        } else if (
            input.state === 'published' &&
            updateData.publishedAt === null
        ) {
            updateData.publishedAt = existing.publishedAt ?? new Date();
        }
    } else if (
        existing.state === 'published' &&
        updateData.publishedAt === null
    ) {
        updateData.publishedAt = existing.publishedAt ?? new Date();
    }

    if (changesNothing(updateData, existing)) {
        // A save whose answer got lost comes again with its old version. The
        // editor may go on only if the page also has the status it counts on.
        const isStored =
            !input.expectedUpdatedAt ||
            input.expectedUpdatedAt.getTime() ===
                existing.updatedAt.getTime() ||
            existing.state === (input.state ?? input.expectedState);
        return isStored ? existing : null;
    }

    const next = await storage().transaction(async (tx) => {
        const [updated] = await tx
            .update(cmsPages)
            .set({
                ...updateData,
                updatedAt: nextVersion(input.expectedUpdatedAt),
            })
            .where(
                and(
                    eq(cmsPages.id, input.id),
                    eq(cmsPages.isDeleted, false),
                    matchesVersion(cmsPages.updatedAt, input.expectedUpdatedAt),
                ),
            )
            .returning();
        if (!updated) {
            return null;
        }

        await tx.insert(cmsPageRevisions).values({
            ...cmsPageRevisionValues(existing, updated),
            cmsPageId: input.id,
            action:
                existing.state !== updated.state
                    ? 'cms_page.state_changed'
                    : 'cms_page.updated',
            actorId: actor?.id,
            actorName: actor?.name,
        });
        return updated;
    });
    if (!next) {
        return null;
    }

    await bustCmsPageCaches([existing.slug, next.slug]);

    return next;
}

export async function updateCmsPageState(
    id: number,
    state: CmsPageState,
    actor?: CmsActor,
) {
    await updateCmsPage({ id, state }, actor);
}

function cmsPageRevisionValues(
    previous: SelectCmsPage,
    next: SelectCmsPage,
): Omit<InsertCmsPageRevision, 'cmsPageId' | 'action'> {
    return {
        previousSlug: previous.slug,
        nextSlug: next.slug,
        previousTitle: previous.title,
        nextTitle: next.title,
        previousContent: previous.content,
        nextContent: next.content,
        previousContentKind: previous.contentKind,
        nextContentKind: next.contentKind,
        previousCategory: previous.category,
        nextCategory: next.category,
        previousTags: previous.tags,
        nextTags: next.tags,
        previousState: previous.state,
        nextState: next.state,
        previousMetaTitle: previous.metaTitle,
        nextMetaTitle: next.metaTitle,
        previousMetaDescription: previous.metaDescription,
        nextMetaDescription: next.metaDescription,
        previousMetaImageUrl: previous.metaImageUrl,
        nextMetaImageUrl: next.metaImageUrl,
        previousMetaImagePoiX: previous.metaImagePoiX,
        nextMetaImagePoiX: next.metaImagePoiX,
        previousMetaImagePoiY: previous.metaImagePoiY,
        nextMetaImagePoiY: next.metaImagePoiY,
        previousSeoImageUrl: previous.seoImageUrl,
        nextSeoImageUrl: next.seoImageUrl,
        previousCanonicalPath: previous.canonicalPath,
        nextCanonicalPath: next.canonicalPath,
        previousNoIndex: previous.noIndex,
        nextNoIndex: next.noIndex,
        previousPublishedAt: previous.publishedAt,
        nextPublishedAt: next.publishedAt,
    };
}

function cmsPageRevisionState(
    previousState: string | null,
    nextState: string | null,
): CmsPageState {
    const state = previousState ?? nextState;
    return state && isCmsPageState(state) ? state : 'draft';
}

export async function softDeleteCmsPage(id: number, actor?: CmsActor) {
    const existing = await getCmsPage(id);
    if (!existing) {
        throw new Error(`CMS page with id ${id} not found.`);
    }
    if (existing.state === 'published') {
        throw new Error('CMS page must be unpublished before deletion.');
    }

    const [deleted] = await storage()
        .update(cmsPages)
        .set({ isDeleted: true })
        .where(
            and(
                eq(cmsPages.id, id),
                eq(cmsPages.isDeleted, false),
                ne(cmsPages.state, 'published'),
            ),
        )
        .returning({ id: cmsPages.id });
    if (!deleted) {
        throw new Error('CMS page must be unpublished before deletion.');
    }

    await storage()
        .insert(cmsPageRevisions)
        .values({
            ...cmsPageRevisionValues(existing, existing),
            cmsPageId: id,
            action: 'cms_page.deleted',
            actorId: actor?.id,
            actorName: actor?.name,
        });

    await bustCmsPageCaches([existing.slug]);
}

export async function getCmsPageRevisions(cmsPageId: number) {
    return storage().query.cmsPageRevisions.findMany({
        where: eq(cmsPageRevisions.cmsPageId, cmsPageId),
        orderBy: (revisions, { desc }) => [
            desc(revisions.createdAt),
            desc(revisions.id),
        ],
    });
}

export async function restoreCmsPageRevision(
    cmsPageId: number,
    revisionId: number,
    actor?: CmsActor,
) {
    const revision = await storage().query.cmsPageRevisions.findFirst({
        where: and(
            eq(cmsPageRevisions.id, revisionId),
            eq(cmsPageRevisions.cmsPageId, cmsPageId),
        ),
    });
    if (!revision) throw new Error('CMS page revision not found.');
    const restoreNextSnapshot = revision.action === 'cms_page.created';
    await updateCmsPage(
        {
            id: cmsPageId,
            slug: restoreNextSnapshot
                ? (revision.nextSlug ?? '')
                : (revision.previousSlug ?? ''),
            title: restoreNextSnapshot
                ? (revision.nextTitle ?? '')
                : (revision.previousTitle ?? ''),
            content: restoreNextSnapshot
                ? revision.nextContent
                : revision.previousContent,
            contentKind: restoreNextSnapshot
                ? normalizeCmsPageContentKind(revision.nextContentKind)
                : normalizeCmsPageContentKind(revision.previousContentKind),
            category: restoreNextSnapshot
                ? revision.nextCategory
                : revision.previousCategory,
            tags: restoreNextSnapshot
                ? revision.nextTags
                : revision.previousTags,
            state: cmsPageRevisionState(
                restoreNextSnapshot ? null : revision.previousState,
                restoreNextSnapshot ? revision.nextState : null,
            ),
            metaTitle: restoreNextSnapshot
                ? revision.nextMetaTitle
                : revision.previousMetaTitle,
            metaDescription: restoreNextSnapshot
                ? revision.nextMetaDescription
                : revision.previousMetaDescription,
            metaImageUrl: restoreNextSnapshot
                ? revision.nextMetaImageUrl
                : revision.previousMetaImageUrl,
            metaImagePoiX: restoreNextSnapshot
                ? revision.nextMetaImagePoiX
                : revision.previousMetaImagePoiX,
            metaImagePoiY: restoreNextSnapshot
                ? revision.nextMetaImagePoiY
                : revision.previousMetaImagePoiY,
            seoImageUrl: restoreNextSnapshot
                ? revision.nextSeoImageUrl
                : revision.previousSeoImageUrl,
            canonicalPath: restoreNextSnapshot
                ? revision.nextCanonicalPath
                : revision.previousCanonicalPath,
            noIndex:
                (restoreNextSnapshot
                    ? revision.nextNoIndex
                    : revision.previousNoIndex) ?? false,
        },
        actor,
    );
}

export function cmsPagePublicPath(page: Pick<SelectCmsPage, 'slug'>) {
    return `/${page.slug}`;
}
