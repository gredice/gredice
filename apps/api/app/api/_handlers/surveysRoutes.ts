import {
    archiveSurvey,
    createSurveyDefinition,
    createSurveyDraftVersion,
    createSurveySend,
    getSurveyAdminDetails,
    getSurveyAssignmentRuntime,
    getSurveyResultsAdmin,
    listAssignedSurveysForUser,
    listSurveysAdmin,
    previewSurveyAudience,
    publishSurveyVersion,
    seedDeliverySatisfactionSurveyDefinition,
    startSurveyAssignment,
    submitSurveyResponse,
    validateSurveyQuestions,
} from '@gredice/storage';
import { z } from 'zod';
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
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';

const route = defineApiRoute<{ Variables: AuthVariables }>();

const SurveyListQuery = z.object(paginationQuery());
const SurveyListPosition = z.object({
    id: z.string().min(1),
    sortAt: z.iso.datetime(),
});

const SurveyAssignmentResponse = {
    type: 'object',
    required: ['id', 'surveyId', 'versionId', 'status', 'createdAt', 'title'],
    properties: {
        title: { type: 'string' },
        purpose: { type: 'string', nullable: true },
        expiresAt: { type: 'string', format: 'date-time', nullable: true },
        id: { type: 'string' },
        surveyId: { type: 'string' },
        versionId: { type: 'string' },
        status: { type: 'string', enum: ['pending', 'started'] },
        createdAt: { type: 'string', format: 'date-time' },
    },
};

const SurveyAdminResponse = {
    type: 'object',
    required: ['survey', 'versions', 'assignmentCount', 'responseCount'],
    properties: {
        survey: { type: 'object' },
        versions: { type: 'array', items: { type: 'object' } },
        assignmentCount: { type: 'integer', minimum: 0 },
        responseCount: { type: 'integer', minimum: 0 },
    },
};

const showWhen = z
    .union([
        z.object({ questionKey: z.string().min(1), equals: z.string().min(1) }),
        z.object({
            questionKey: z.string().min(1),
            atMost: z.number().int().min(0).max(10),
        }),
    ])
    .optional();
export const questionSettingsSchema = z
    .discriminatedUnion('type', [
        z.object({
            type: z.literal('opinion_scale'),
            showWhen,
            min: z.number().int().min(0).max(10),
            max: z.number().int().min(0).max(10),
            step: z.number().int().positive().optional(),
            minLabel: z.string().trim().nullable().optional(),
            maxLabel: z.string().trim().nullable().optional(),
        }),
        z.object({
            type: z.literal('long_text'),
            showWhen,
            format: z
                .enum([
                    'short_text',
                    'single_choice',
                    'multiple_choice',
                    'street',
                    'postal_code',
                    'city',
                ])
                .optional(),
            options: z
                .array(z.string().trim().min(1).max(200))
                .min(2)
                .max(50)
                .optional(),
            maxLength: z.number().int().positive().optional(),
            placeholder: z.string().trim().nullable().optional(),
        }),
        z.object({
            type: z.literal('contact_info'),
            showWhen,
            requireAll: z.boolean().optional(),
            fields: z
                .array(z.enum(['first_name', 'last_name', 'phone', 'email']))
                .min(1),
            phoneDefaultCountry: z.string().trim().nullable().optional(),
        }),
    ])
    .superRefine((settings, context) => {
        if (
            settings.type === 'long_text' &&
            (settings.format === 'single_choice' ||
                settings.format === 'multiple_choice') &&
            (!settings.options ||
                new Set(settings.options).size !== settings.options.length)
        )
            context.addIssue({
                code: 'custom',
                message: 'Odabir zahtijeva različite mogućnosti.',
                path: ['options'],
            });
        if (settings.type !== 'opinion_scale') return;

        const range = settings.max - settings.min;
        if (range <= 0) {
            context.addIssue({
                code: 'custom',
                message: 'Opinion scale maximum must be greater than minimum',
                path: ['max'],
            });
            return;
        }

        if (
            settings.step !== undefined &&
            (settings.step > range || range % settings.step !== 0)
        ) {
            context.addIssue({
                code: 'custom',
                message:
                    'Opinion scale step must evenly divide the configured bounds',
                path: ['step'],
            });
        }
    });

const questionSchema = z.object({
    key: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(500),
    description: z.string().trim().max(1000).nullable().optional(),
    type: z.enum(['opinion_scale', 'long_text', 'contact_info']),
    required: z.boolean().optional(),
    settings: questionSettingsSchema,
    scoreMetadata: z
        .object({
            internalScore: z.boolean().optional(),
            publicScore: z.boolean().optional(),
            npsLike: z.boolean().optional(),
        })
        .optional(),
});

const surveyDefinitionSchema = z.object({
    key: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(300),
    description: z.string().trim().max(2000).nullable().optional(),
    category: z.string().trim().min(1).max(120).optional(),
    introTitle: z.string().trim().max(300).nullable().optional(),
    introDescription: z.string().trim().max(2000).nullable().optional(),
    thankYouTitle: z.string().trim().max(300).nullable().optional(),
    thankYouDescription: z.string().trim().max(2000).nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    questions: z
        .array(questionSchema)
        .min(1)
        .max(50)
        .superRefine((questions, context) => {
            try {
                validateSurveyQuestions(questions);
            } catch (error) {
                context.addIssue({
                    code: 'custom',
                    message:
                        error instanceof Error
                            ? error.message
                            : 'Invalid survey questions.',
                });
            }
        }),
});

const surveyVersionDraftSchema = surveyDefinitionSchema.omit({
    key: true,
    category: true,
});

const audienceSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('accounts'),
        accountIds: z.array(z.string().trim().min(1)).min(1).max(500),
    }),
    z.object({
        type: z.literal('users'),
        userIds: z.array(z.string().trim().min(1)).min(1).max(1000),
        accountIds: z
            .array(z.string().trim().min(1))
            .min(1)
            .max(500)
            .optional(),
    }),
    z.object({
        type: z.literal('explicit'),
        recipients: z
            .array(
                z.object({
                    accountId: z.string().trim().min(1),
                    userId: z.string().trim().min(1).nullable().optional(),
                }),
            )
            .min(1)
            .max(1000),
    }),
]);

const sendSchema = z.object({
    surveyId: z.string().trim().min(1).optional(),
    surveyKey: z.string().trim().min(1).optional(),
    versionId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).max(200),
    audience: audienceSchema,
    channelPolicy: z.object({
        inApp: z.boolean().default(true),
        email: z.boolean().default(false),
    }),
    contextKey: z.string().trim().min(1).max(240),
    context: z.record(z.string(), z.unknown()).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    scheduledAt: z.coerce.date().nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
});

const submitAnswerSchema = z.object({
    questionId: z.string().trim().min(1).optional(),
    questionKey: z.string().trim().min(1).optional(),
    value: z.unknown().optional(),
});

function responseForSubmitStatus(status: string) {
    switch (status) {
        case 'not_found':
            return 404;
        case 'unauthorized':
            return 403;
        case 'expired':
        case 'already_submitted':
            return 409;
        case 'invalid':
            return 400;
        default:
            return 400;
    }
}

const app = {
    getAssignments: route(
        '/assignments',
        describeRoute({
            description:
                'List pending and started surveys assigned to the current user and account.',
            security: authSecurity,
            responses: paginationResponse(SurveyAssignmentResponse),
        }),
        zValidator('query', SurveyListQuery),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId, userId } = context.get('authContext');
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec(
                JSON.stringify(['survey-assignments', accountId, userId]),
                SurveyListPosition,
            );
            const assignments = await listAssignedSurveysForUser({
                accountId,
                userId,
                page: {
                    limit,
                    after:
                        cursor === undefined ? undefined : codec.decode(cursor),
                },
            });
            const page = cursorPage(assignments, limit, ({ id, sortAt }) =>
                codec.encode({ id, sortAt }),
            );
            return context.json({
                items: page.items.map(
                    ({
                        id,
                        title,
                        purpose,
                        surveyId,
                        versionId,
                        status,
                        createdAt,
                        expiresAt,
                    }) => ({
                        id,
                        title,
                        purpose,
                        surveyId,
                        versionId,
                        status,
                        createdAt,
                        expiresAt,
                    }),
                ),
                nextCursor: page.nextCursor,
            });
        },
    ),
    getAssignmentsByAssignmentId: route(
        '/assignments/:assignmentId',
        describeRoute({
            description:
                'Load an assigned survey version and ordered questions for the current user.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'param',
            z.object({ assignmentId: z.string().trim().min(1) }),
        ),
        async (context) => {
            const { assignmentId } = context.req.valid('param');
            const { accountId, userId } = context.get('authContext');
            const runtime = await getSurveyAssignmentRuntime({
                accountId,
                assignmentId,
                markOpened: true,
                userId,
            });
            if (!runtime) {
                return context.json(
                    { error: 'Survey assignment not found' },
                    404,
                );
            }
            const { assignment, version, survey, questions, response } =
                runtime;
            return context.json(
                {
                    assignment: {
                        id: assignment.id,
                        status: assignment.status,
                        expiresAt: assignment.expiresAt,
                        shared: !assignment.userId,
                        context: {
                            monthKey: assignment.context.monthKey,
                            deliveryCount:
                                typeof assignment.context.deliveryCount ===
                                'number'
                                    ? assignment.context.deliveryCount
                                    : undefined,
                        },
                    },
                    version: {
                        title: version.title,
                        introTitle: version.introTitle,
                        introDescription: version.introDescription,
                        thankYouTitle: version.thankYouTitle,
                        thankYouDescription: version.thankYouDescription,
                    },
                    survey: { key: survey.key, title: survey.title },
                    questions: questions.map(
                        ({
                            id,
                            key,
                            title,
                            description,
                            required,
                            type,
                            sortOrder,
                            settings,
                        }) => ({
                            id,
                            key,
                            title,
                            description,
                            required,
                            type,
                            sortOrder,
                            settings,
                        }),
                    ),
                    response: response ? { id: response.id } : null,
                },
                200,
            );
        },
    ),
    postAssignmentsByAssignmentIdStart: route(
        '/assignments/:assignmentId/start',
        describeRoute({
            description:
                'Mark a pending assigned survey as started for the current user.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'param',
            z.object({ assignmentId: z.string().trim().min(1) }),
        ),
        async (context) => {
            const { assignmentId } = context.req.valid('param');
            const { accountId, userId } = context.get('authContext');
            const assignment = await startSurveyAssignment({
                accountId,
                assignmentId,
                userId,
            });
            if (!assignment) {
                return context.json(
                    { error: 'Survey assignment not found' },
                    404,
                );
            }
            return context.json(
                {
                    assignment: {
                        id: assignment.id,
                        status: assignment.status,
                    },
                },
                200,
            );
        },
    ),
    postAssignmentsByAssignmentIdSubmit: route(
        '/assignments/:assignmentId/submit',
        describeRoute({
            description:
                'Submit answers for an assigned survey after validating assignment ownership and question types.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'param',
            z.object({ assignmentId: z.string().trim().min(1) }),
        ),
        zValidator(
            'json',
            z.object({
                answers: z.array(submitAnswerSchema).max(100),
                metadata: z.record(z.string(), z.unknown()).optional(),
            }),
        ),
        async (context) => {
            const { assignmentId } = context.req.valid('param');
            const payload = context.req.valid('json');
            const { accountId, userId } = context.get('authContext');
            const result = await submitSurveyResponse({
                accountId,
                answers: payload.answers,
                assignmentId,
                metadata: payload.metadata,
                userId,
            });
            if (!result.ok) {
                return context.json(
                    result,
                    responseForSubmitStatus(result.status),
                );
            }
            return context.json(result, 201);
        },
    ),
    getAdmin: route(
        '/admin',
        describeRoute({
            description:
                'List survey definitions with version, assignment, and response counts for admins.',
            security: authSecurity,
            responses: paginationResponse(SurveyAdminResponse),
        }),
        zValidator('query', SurveyListQuery),
        authValidator(['admin']),
        async (context) => {
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec('surveys-admin', SurveyListPosition);
            const rows = await listSurveysAdmin({
                limit,
                after: cursor === undefined ? undefined : codec.decode(cursor),
            });
            const page = cursorPage(rows, limit, ({ survey, sortAt }) =>
                codec.encode({ id: survey.id, sortAt }),
            );
            return context.json({
                items: page.items.map(
                    ({ sortAt: _sortAt, ...survey }) => survey,
                ),
                nextCursor: page.nextCursor,
            });
        },
    ),
    postAdminDefinitions: route(
        '/admin/definitions',
        describeRoute({
            description:
                'Create a draft survey definition with the first version and ordered questions.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('json', surveyDefinitionSchema),
        async (context) => {
            const payload = context.req.valid('json');
            const { userId } = context.get('authContext');
            const created = await createSurveyDefinition({
                ...payload,
                createdByUserId: userId,
            });
            return context.json(created, 201);
        },
    ),
    postAdminDeliverySatisfactionSeed: route(
        '/admin/delivery-satisfaction/seed',
        describeRoute({
            description:
                'Create or return the delivery satisfaction survey definition based on the current Typeform contract.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator(
            'json',
            z
                .object({ publish: z.boolean().optional() })
                .optional()
                .default({}),
        ),
        async (context) => {
            const { publish } = context.req.valid('json');
            const { userId } = context.get('authContext');
            const survey = await seedDeliverySatisfactionSurveyDefinition({
                createdByUserId: userId,
                publish,
            });
            return context.json({ survey }, 200);
        },
    ),
    postAdminAudiencePreview: route(
        '/admin/audience/preview',
        describeRoute({
            description:
                'Preview survey recipients for an admin-selected user/account audience.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('json', z.object({ audience: audienceSchema })),
        async (context) => {
            const { audience } = context.req.valid('json');
            const preview = await previewSurveyAudience(audience);
            return context.json({ preview }, 200);
        },
    ),
    postAdminSends: route(
        '/admin/sends',
        describeRoute({
            description:
                'Create assignments only for an admin-selected audience. This endpoint does not deliver messages or schedule future dispatch.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('json', sendSchema),
        async (context) => {
            const payload = context.req.valid('json');
            const { accountId, userId } = context.get('authContext');
            if (
                (!payload.channelPolicy.inApp &&
                    !payload.channelPolicy.email) ||
                (payload.scheduledAt && payload.scheduledAt > new Date()) ||
                (payload.expiresAt && payload.expiresAt <= new Date())
            )
                return context.json(
                    {
                        error: 'Select a channel and a valid immediate delivery window.',
                    },
                    400,
                );
            const audience = await previewSurveyAudience(payload.audience);
            if (!audience.targetCount || audience.unmatchedRecipientCount)
                return context.json({ error: 'Invalid audience' }, 400);
            const send = await createSurveySend({
                ...payload,
                createdByUserId: userId,
                createdFromAccountId: accountId,
            });
            return context.json(send, 201);
        },
    ),
    getAdminBySurveyId: route(
        '/admin/:surveyId',
        describeRoute({
            description:
                'Get survey definition details, versions, sends, recent assignments, and admin result summary.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('param', z.object({ surveyId: z.string().trim().min(1) })),
        async (context) => {
            const { surveyId } = context.req.valid('param');
            const details = await getSurveyAdminDetails(surveyId);
            if (!details) {
                return context.json({ error: 'Survey not found' }, 404);
            }
            return context.json(details, 200);
        },
    ),
    postAdminBySurveyIdVersions: route(
        '/admin/:surveyId/versions',
        describeRoute({
            description:
                'Create a new draft survey version with ordered questions for an existing survey.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('param', z.object({ surveyId: z.string().trim().min(1) })),
        zValidator('json', surveyVersionDraftSchema),
        async (context) => {
            const { surveyId } = context.req.valid('param');
            const payload = context.req.valid('json');
            const { versionId } = await createSurveyDraftVersion(
                surveyId,
                payload,
            );
            return context.json({ versionId }, 201);
        },
    ),
    postAdminBySurveyIdVersionsByVersionIdPublish: route(
        '/admin/:surveyId/versions/:versionId/publish',
        describeRoute({
            description:
                'Publish a survey version and make it the active immutable version for new assignments.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator(
            'param',
            z.object({
                surveyId: z.string().trim().min(1),
                versionId: z.string().trim().min(1),
            }),
        ),
        async (context) => {
            const { surveyId, versionId } = context.req.valid('param');
            await publishSurveyVersion({ surveyId, versionId });
            return context.json({ success: true }, 200);
        },
    ),
    postAdminBySurveyIdArchive: route(
        '/admin/:surveyId/archive',
        describeRoute({
            description:
                'Archive a survey definition without deleting historical assignments, responses, or answers.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('param', z.object({ surveyId: z.string().trim().min(1) })),
        async (context) => {
            const { surveyId } = context.req.valid('param');
            await archiveSurvey(surveyId);
            return context.json({ success: true }, 200);
        },
    ),
    getAdminBySurveyIdResults: route(
        '/admin/:surveyId/results',
        describeRoute({
            description:
                'Get admin-only survey response details and numeric aggregates, optionally filtered by version and delivery month.',
            security: authSecurity,
        }),
        authValidator(['admin']),
        zValidator('param', z.object({ surveyId: z.string().trim().min(1) })),
        zValidator(
            'query',
            z.object({
                versionId: z.string().trim().min(1).optional(),
                monthKey: z.string().trim().min(1).optional(),
                from: z.coerce.date().optional(),
                to: z.coerce.date().optional(),
            }),
        ),
        async (context) => {
            const { surveyId } = context.req.valid('param');
            const query = context.req.valid('query');
            const results = await getSurveyResultsAdmin({
                surveyId,
                versionId: query.versionId,
                monthKey: query.monthKey,
                from: query.from,
                to: query.to,
            });
            if (!results) {
                return context.json({ error: 'Survey not found' }, 404);
            }
            return context.json(results, 200);
        },
    ),
};

export default app;
