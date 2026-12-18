import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import {
    CommunityEditRequestError,
    countAcceptedCommunityEditRequests,
    createCommunityEditRequest,
    createCommunityEntitySuggestion,
    type EntityStandardized,
    getCmsPageBySlug,
    getCommunityEditableFieldsForEntity,
    getEntityDisplayLabels,
    getPublishedCmsPageBySlug,
    getPublishedEntitiesFormattedPage,
    getPublishedEntityFormatted,
    getUser,
    listCommunityEditRequestsForSubmitter,
    listPublishedCmsPages,
    normalizeDirectorySearchText,
    parseCmsPageContent,
    searchDirectoryEntities,
} from '@gredice/storage';
import { z } from 'zod';
import {
    communityEditRequestStatus,
    presentCommunityEditRequest,
} from '../../../lib/communityEdits/communityEditPresentation';
import { communityEditHistoryItemSchema } from '../../../lib/docs/directoryPaginationSchemas';
import { authSecurity } from '../../../lib/docs/security';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';
import {
    cacheControlPresets,
    setCacheControl,
} from '../../../lib/http/cacheControl';

import { directorySearchPositionSchema } from '../../../lib/http/directoryPagination';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';

const route = defineApiRoute<{ Variables: AuthVariables }>();
const directoryIdSchema = z.int32().positive();
const pagesCursor = cursorCodec('directories/pages', directoryIdSchema);

function filterValues(values: string | string[] | undefined) {
    return Array.isArray(values) ? values : values ? [values] : [];
}

function normalizedFilters(values: string[]) {
    return [
        ...new Set(values.map((value) => value.trim()).filter(Boolean)),
    ].sort();
}

const localCmsPagePreviewSecret = 'local-preview-secret';

function isLocalPreviewHost(hostname: string) {
    return (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.endsWith('.gredice.test')
    );
}

function cmsPagePreviewSecret(requestUrl: string) {
    const configuredSecret = process.env.CMS_PAGES_PREVIEW_SECRET?.trim();
    if (configuredSecret) {
        return configuredSecret;
    }

    const hostname = new URL(requestUrl).hostname;
    return isLocalPreviewHost(hostname) ? localCmsPagePreviewSecret : null;
}

const communityEditMinePageSize = 50;
const communityEditSubmittedValueSchema = z.unknown();
// The path is shown back as a link (submitter list, public profile), so it
// must stay a same-site path: one leading slash, no protocol-relative form.
const communityPublicPathSchema = z
    .string()
    .min(1)
    .max(500)
    .regex(/^\/(?!\/)[^\\]*$/, 'publicPath must be a same-site path.');
const communityPlantHealthSuggestionFields = {
    affectedPlantIds: z.array(z.number().int().positive()).min(1).max(50),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(2000),
    symptoms: z.string().trim().min(1).max(4000),
    favorableConditions: z.string().trim().min(1).max(4000),
    severity: z.string().max(1000).nullable().optional(),
    source: z.string().max(500).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
    publicPath: communityPublicPathSchema,
};
const communityEntitySuggestionSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.enum(['plantSort', 'plantTip']),
        parentPlantId: z.number().int().positive(),
        name: z.string().trim().min(1).max(200),
        description: z.string().trim().min(1).max(2000),
        source: z.string().max(500).nullable().optional(),
        note: z.string().max(1000).nullable().optional(),
        publicPath: communityPublicPathSchema,
    }),
    z.object({
        kind: z.literal('operation'),
        plantStageId: z.number().int().positive(),
        application: z.enum([
            'farm',
            'garden',
            'plant',
            'raisedBed1m',
            'raisedBedFull',
        ]),
        name: z.string().trim().min(1).max(200),
        description: z.string().trim().min(1).max(2000),
        source: z.string().max(500).nullable().optional(),
        note: z.string().max(1000).nullable().optional(),
        publicPath: communityPublicPathSchema,
    }),
    z.object({
        kind: z.literal('disease'),
        ...communityPlantHealthSuggestionFields,
    }),
    z.object({
        kind: z.literal('pest'),
        ...communityPlantHealthSuggestionFields,
    }),
]);

function communityEditErrorResponse(error: CommunityEditRequestError) {
    const status: 400 | 409 = error.code === 'conflict' ? 409 : 400;
    return {
        status,
        body: {
            error: error.code,
            message: error.message,
        },
    };
}

const app = {
    getSearch: route(
        '/search',
        zValidator(
            'query',
            z.object({
                q: z.string().trim().min(2).max(200),
                category: z.union([z.string(), z.array(z.string())]).optional(),
                entityType: z
                    .union([z.string(), z.array(z.string())])
                    .optional(),
                ...paginationQuery(20, 50),
            }),
        ),
        async (context) => {
            const query = context.req.valid('query');
            const categories = normalizedFilters(
                filterValues(query.category).map((value) =>
                    value.trim() === 'operation' ? 'operations' : value,
                ),
            );
            const entityTypes = normalizedFilters(
                filterValues(query.entityType),
            );
            const codec = cursorCodec(
                JSON.stringify([
                    'directories/search',
                    normalizeDirectorySearchText(query.q),
                    categories,
                    entityTypes,
                ]),
                directorySearchPositionSchema,
            );
            const rows = await searchDirectoryEntities({
                query: query.q,
                publicCategories: categories,
                entityTypeNames: entityTypes,
                limit: query.limit + 1,
                after:
                    query.cursor === undefined
                        ? undefined
                        : codec.decode(query.cursor),
            });
            const page = cursorPage(rows, query.limit, (row) =>
                codec.encode(row.position),
            );
            setCacheControl(context, cacheControlPresets.publicRead);
            return context.json({
                nextCursor: page.nextCursor,
                query: query.q,
                items: page.items.map((row) => ({
                    entityId: row.entityId,
                    entityType: row.entityTypeName,
                    category: row.publicCategory,
                    categoryLabel: row.publicCategoryLabel,
                    title: row.title,
                    summary: row.summary,
                    imageUrl: row.imageUrl,
                    imageAlt: row.imageAlt,
                    visualKey: row.visualKey,
                    href: `https://www.gredice.com${row.publicUrl}`,
                    rank: row.score,
                    publishedAt: row.publishedAt,
                    updatedAt: row.updatedAt,
                })),
            });
        },
    ),
    getPages: route(
        '/pages',
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { limit, cursor } = context.req.valid('query');
            const pages = await listPublishedCmsPages({
                limit: limit + 1,
                beforeId:
                    cursor === undefined
                        ? undefined
                        : pagesCursor.decode(cursor),
            });
            const page = cursorPage(pages, limit, (row) =>
                pagesCursor.encode(row.id),
            );
            setCacheControl(context, cacheControlPresets.publicRead);
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map(({ id: _id, ...summary }) => summary),
            });
        },
    ),
    getPagesBySlug: route(
        '/pages/:slug{.+}',
        zValidator(
            'query',
            z.object({
                draft: z.string().optional(),
            }),
        ),
        async (context) => {
            const slug = context.req.param('slug');
            const includeDraft = context.req.valid('query').draft === '1';
            const previewSecret = context.req.header('x-preview-secret');
            const expectedPreviewSecret = cmsPagePreviewSecret(context.req.url);

            const canAccessDraft =
                includeDraft &&
                Boolean(expectedPreviewSecret) &&
                previewSecret === expectedPreviewSecret;

            const page = canAccessDraft
                ? await getCmsPageBySlug(slug)
                : await getPublishedCmsPageBySlug(slug);
            if (
                !page ||
                (!canAccessDraft &&
                    (page.state !== 'published' || !page.publishedAt))
            ) {
                // A publish or rename can turn this miss into a hit immediately.
                context.header('Cache-Control', 'private, no-store');
                return context.json(
                    { error: 'Page not found' },
                    { status: 404 },
                );
            }

            let content: unknown[] = [];
            let renderMode = 'container';
            let renderMaxWidth = 'lg';
            if (page.content) {
                try {
                    const parsed = parseCmsPageContent(page.content);
                    content = parsed.sections;
                    renderMode = parsed.renderMode;
                    renderMaxWidth = parsed.renderMaxWidth;
                } catch {
                    content = [];
                }
            }

            if (canAccessDraft) {
                context.header('Cache-Control', 'private, no-store');
            } else {
                setCacheControl(context, cacheControlPresets.publicRead);
            }
            return context.json({
                slug: page.slug,
                title: page.title,
                contentKind: page.contentKind,
                category: page.category,
                tags: page.tags,
                content,
                renderMode,
                renderMaxWidth,
                state: page.state,
                publishedAt: page.publishedAt,
                metaTitle: page.metaTitle,
                metaDescription: page.metaDescription,
                metaImageUrl: page.metaImageUrl,
                metaImagePoiX: page.metaImagePoiX,
                metaImagePoiY: page.metaImagePoiY,
                seoImageUrl: page.seoImageUrl,
                canonicalPath: page.canonicalPath,
                noIndex: page.noIndex,
                updatedAt: page.updatedAt,
            });
        },
    ),
    getEntitiesByEntityType: route(
        '/entities/:entityType',
        zValidator(
            'param',
            z.object({
                entityType: z.string(),
            }),
        ),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { entityType } = context.req.valid('param');
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec(
                `directories/entities/${entityType}`,
                directoryIdSchema,
            );
            const entities = await getPublishedEntitiesFormattedPage(
                entityType,
                {
                    limit: limit + 1,
                    afterId:
                        cursor === undefined ? undefined : codec.decode(cursor),
                },
            );
            setCacheControl(context, cacheControlPresets.publicRead);
            return context.json(
                cursorPage(entities, limit, (row) => codec.encode(row.id)),
            );
        },
    ),
    getEntitiesByEntityTypeByEntityId: route(
        '/entities/:entityType/:entityId',
        zValidator(
            'param',
            z.object({
                entityType: z.string(),
                entityId: z.string(),
            }),
        ),
        async (context) => {
            const { entityType, entityId } = context.req.valid('param');
            const entityIdNumber = Number(entityId);
            if (
                String(entityIdNumber) !== entityId ||
                !directoryIdSchema.safeParse(entityIdNumber).success
            ) {
                return context.json(
                    { error: 'Invalid entityId' },
                    { status: 400 },
                );
            }
            const entity =
                await getPublishedEntityFormatted<EntityStandardized>(
                    entityIdNumber,
                    entityType,
                );
            if (
                entity?.id !== entityIdNumber ||
                entity.entityType?.name !== entityType
            ) {
                return context.json(
                    { error: 'Entity not found' },
                    { status: 404 },
                );
            }
            setCacheControl(context, cacheControlPresets.publicRead);
            return context.json(entity);
        },
    ),
    getCommunityEditsEntitiesByEntityTypeByEntityIdFields: route(
        '/community-edits/entities/:entityType/:entityId/fields',
        describeRoute({
            description:
                'List public-editable fields for an authenticated user editing a directory entity.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'param',
            z.object({
                entityType: z.string(),
                entityId: z.coerce.number().int().positive(),
            }),
        ),
        zValidator(
            'query',
            z.object({
                sectionKey: z.string().optional(),
            }),
        ),
        async (context) => {
            const { entityType, entityId } = context.req.valid('param');
            const { sectionKey } = context.req.valid('query');

            try {
                const fields = await getCommunityEditableFieldsForEntity({
                    entityTypeName: entityType,
                    entityId,
                    sectionKey,
                });

                return context.json({
                    entityTypeName: entityType,
                    entityId,
                    sectionKey: sectionKey ?? null,
                    fields,
                });
            } catch (error) {
                if (error instanceof CommunityEditRequestError) {
                    const response = communityEditErrorResponse(error);
                    return context.json(response.body, response.status);
                }
                throw error;
            }
        },
    ),
    getCommunityEditsMine: route(
        '/community-edits/mine',
        describeRoute({
            description:
                "List the authenticated user's own community edit requests and entity suggestions, newest first, with their review status and the moderator's reply.",
            security: authSecurity,
            responses: paginationResponse(communityEditHistoryItemSchema, {
                acceptedCount: { type: 'integer', minimum: 0 },
            }),
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'query',
            z.object(paginationQuery(communityEditMinePageSize)),
        ),
        async (context) => {
            const { userId } = context.get('authContext');
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec(
                `directories/community-edits/mine/${userId}`,
                directoryIdSchema,
            );
            const [listedRequests, acceptedCount] = await Promise.all([
                listCommunityEditRequestsForSubmitter(userId, {
                    limit: limit + 1,
                    beforeId:
                        cursor === undefined ? undefined : codec.decode(cursor),
                }),
                countAcceptedCommunityEditRequests(userId),
            ]);
            const page = cursorPage(listedRequests, limit, (row) =>
                codec.encode(row.id),
            );
            const entityLabels = new Map(
                (
                    await getEntityDisplayLabels(
                        page.items.map((request) => request.entityId),
                    )
                ).map((entity) => [entity.id, entity.label]),
            );

            context.header('Cache-Control', 'no-store');
            return context.json({
                acceptedCount,
                nextCursor: page.nextCursor,
                items: page.items.map((request) => ({
                    id: request.id,
                    status: communityEditRequestStatus(request.status),
                    ...presentCommunityEditRequest(request, entityLabels),
                    publicPath: request.publicPath,
                    submitterMessage: request.submitterMessage,
                    createdAt: request.createdAt.toISOString(),
                    reviewedAt: request.reviewedAt?.toISOString() ?? null,
                    appliedAt: request.appliedAt?.toISOString() ?? null,
                })),
            });
        },
    ),
    postCommunityEditsEntitySuggestions: route(
        '/community-edits/entity-suggestions',
        describeRoute({
            description:
                'Submit a pending suggestion for a new plant sort, plant tip, operation, disease, or pest. No directory entity is created or published by this endpoint.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        zValidator('json', communityEntitySuggestionSchema),
        async (context) => {
            const authContext = context.get('authContext');
            const user = await getUser(authContext.userId);
            const body = context.req.valid('json');

            try {
                const request = await createCommunityEntitySuggestion({
                    ...body,
                    submitter: {
                        id: authContext.userId,
                        name: safeUserDisplayName(
                            user?.displayName ?? user?.userName,
                        ),
                    },
                });

                return context.json(
                    {
                        status: 'pending_admin_approval',
                        requestId: request.id,
                        requestStatus: request.status,
                        suggestionKind: body.kind,
                    },
                    { status: 201 },
                );
            } catch (error) {
                if (error instanceof CommunityEditRequestError) {
                    const response = communityEditErrorResponse(error);
                    return context.json(response.body, response.status);
                }
                throw error;
            }
        },
    ),
    postCommunityEdits: route(
        '/community-edits',
        describeRoute({
            description:
                'Submit a pending community edit request for admin approval. Live directory content is not changed by this endpoint.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'json',
            z.object({
                entityTypeName: z.string(),
                entityId: z.number().int().positive(),
                publicPath: communityPublicPathSchema,
                sectionKey: z.string().nullable().optional(),
                submitterNote: z.string().max(2000).nullable().optional(),
                changes: z
                    .array(
                        z.object({
                            fieldKey: z.string().min(1),
                            proposedValue: communityEditSubmittedValueSchema,
                            baseValueHash: z.string().nullable().optional(),
                        }),
                    )
                    .min(1)
                    .max(20),
            }),
        ),
        async (context) => {
            const authContext = context.get('authContext');
            const user = await getUser(authContext.userId);
            const body = context.req.valid('json');

            try {
                const request = await createCommunityEditRequest({
                    entityTypeName: body.entityTypeName,
                    entityId: body.entityId,
                    publicPath: body.publicPath,
                    sectionKey: body.sectionKey,
                    submitter: {
                        id: authContext.userId,
                        name: safeUserDisplayName(
                            user?.displayName ?? user?.userName,
                        ),
                    },
                    submitterNote: body.submitterNote,
                    changes: body.changes,
                });

                return context.json(
                    {
                        status: 'pending_admin_approval',
                        requestId: request.id,
                        requestStatus: request.status,
                        changeCount: request.changes.length,
                    },
                    { status: 201 },
                );
            } catch (error) {
                if (error instanceof CommunityEditRequestError) {
                    const response = communityEditErrorResponse(error);
                    return context.json(response.body, response.status);
                }
                throw error;
            }
        },
    ),
};

export default app;
