import { isChoiceFormat, surveyQuestionVisible } from '@gredice/js/surveys';
import 'server-only';
import { randomUUID } from 'node:crypto';
import {
    and,
    asc,
    count,
    desc,
    eq,
    gte,
    inArray,
    isNull,
    lte,
    or,
    sql,
} from 'drizzle-orm';
import {
    advent2026CalendarId,
    advent2026EndsAt,
    advent2026SurveyContextKey,
    advent2026SurveyKey,
} from '../adventPhysicalGiftSurveyContract';
import {
    accountUsers,
    type SelectSurvey,
    type SelectSurveyAnswer,
    type SelectSurveyAssignment,
    type SelectSurveyQuestion,
    type SelectSurveyResponse,
    type SelectSurveySend,
    type SelectSurveyVersion,
    type SurveyAssignmentContext,
    type SurveyContactAnswer,
    type SurveyQuestionScoreMetadata,
    type SurveyQuestionSettings,
    type SurveySendAudience,
    type SurveySendChannelPolicy,
    surveyAnswers,
    surveyAssignments,
    surveyQuestions,
    surveyResponses,
    surveySendDeliveries,
    surveySends,
    surveys,
    surveyVersions,
    users,
} from '../schema';
import { storage } from '../storage';
import {
    type AccountDeletionFenceTransaction,
    withAccountDeletionFenceTransaction,
} from './accountDeletionFenceRepo';
import {
    getAdventPhysicalGifts,
    hasPendingAdventPhysicalGift,
} from './adventPhysicalGiftsRepo';
import { surveyDeliveryCounts, surveyDestinations } from './surveyDeliveryRepo';

export const DELIVERY_SATISFACTION_SURVEY_KEY = 'delivery_satisfaction';
export const DELIVERY_SATISFACTION_TYPEFORM_ID = 'X727vyBk';
export const DELIVERY_SATISFACTION_TYPEFORM_URL =
    'https://form.typeform.com/to/X727vyBk';

export type SurveyQuestionType = SelectSurveyQuestion['type'];
export type SurveyAssignmentStatus = SelectSurveyAssignment['status'];
export type SurveySendDeliveryChannel =
    (typeof surveySendDeliveries.$inferSelect)['channel'];
export type SurveySendDeliveryStatus =
    (typeof surveySendDeliveries.$inferSelect)['status'];

export type SurveyQuestionInput = {
    key: string;
    title: string;
    description?: string | null;
    type: SurveyQuestionType;
    required?: boolean;
    settings: SurveyQuestionSettings;
    scoreMetadata?: SurveyQuestionScoreMetadata;
};

export type SurveyDefinitionInput = {
    key: string;
    title: string;
    description?: string | null;
    category?: string;
    introTitle?: string | null;
    introDescription?: string | null;
    thankYouTitle?: string | null;
    thankYouDescription?: string | null;
    metadata?: Record<string, unknown>;
    createdByUserId?: string | null;
    questions: SurveyQuestionInput[];
};

export type SurveyVersionDefinitionInput = Omit<
    SurveyDefinitionInput,
    'key' | 'category' | 'createdByUserId'
>;

export type DuplicateSurveyDefinitionInput = {
    sourceSurveyId: string;
    sourceVersionId: string;
    key: string;
    title: string;
    createdByUserId?: string | null;
};

export type SurveyRecipient = {
    accountId: string;
    userId?: string | null;
};

export type SurveyAudiencePreview = {
    audienceType: SurveySendAudience['type'];
    targetCount: number;
    accountCount: number;
    userCount: number;
    explicitRecipientCount: number;
    unmatchedRecipientCount: number;
    recipients: SurveyRecipient[];
};

export type SurveyAssignmentSummary = {
    assignment: SelectSurveyAssignment;
    duplicate: boolean;
};

export type SurveyAssignmentResult = {
    assignments: SurveyAssignmentSummary[];
    createdCount: number;
    skippedDuplicateCount: number;
};

export type SurveySendResult = SurveyAssignmentResult & {
    send: SelectSurveySend;
    preview: SurveyAudiencePreview;
};

export type SurveyRuntimeQuestion = SelectSurveyQuestion;

export type SurveyRuntimeAssignment = {
    assignment: SelectSurveyAssignment;
    survey: SelectSurvey;
    version: SelectSurveyVersion;
    questions: SurveyRuntimeQuestion[];
    response: SelectSurveyResponse | null;
};

export type SurveyAnswerInput = {
    questionId?: string;
    questionKey?: string;
    value?: unknown;
};

export type SurveySubmitResult =
    | {
          ok: true;
          responseId: string;
      }
    | {
          ok: false;
          status:
              | 'not_found'
              | 'unauthorized'
              | 'expired'
              | 'already_submitted'
              | 'invalid';
          message: string;
          fieldErrors?: Record<string, string>;
      };

export type SurveyNumericAggregate = {
    versionId: string;
    questionId: string;
    questionKey: string;
    title: string;
    count: number;
    unansweredCount: number;
    average: number | null;
    median: number | null;
    distribution: Record<string, number>;
    scoreMetadata: SurveyQuestionScoreMetadata;
};

export type SurveyResponseSource = SelectSurveyResponse['source'];

export type SurveyResponseFilters = {
    sendId?: string;
    hasComment?: boolean;
    maxScore?: number;
    score?: number;
    questionId?: string;
    followUp?: 'open' | 'done' | 'none';
    versionId?: string | null;
    submittedFrom?: Date | null;
    submittedTo?: Date | null;
    accountId?: string | null;
    userId?: string | null;
    monthKey?: string | null;
    contextQuery?: string | null;
    source?: SurveyResponseSource | null;
};

export type SurveyResponsePageRequest = SurveyResponseFilters & {
    surveyId: string;
    page?: number;
    pageSize?: number;
    includeNumericAggregates?: boolean;
};

export type SurveyResponseAnswerDetail = {
    answer: SelectSurveyAnswer;
    question: SelectSurveyQuestion;
};

export type SurveyResponseDetail = {
    response: SelectSurveyResponse;
    assignment: SelectSurveyAssignment | null;
    version: SelectSurveyVersion;
    accountId: string | null;
    user: SurveyUserRecord | null;
    answers: SurveyResponseAnswerDetail[];
};

export type SurveyResponsePage = {
    survey: SelectSurvey;
    versions: SelectSurveyVersion[];
    questions: SelectSurveyQuestion[];
    responses: SurveyResponseDetail[];
    numericAggregates: SurveyNumericAggregate[];
    totalCount: number;
    page: number;
    pageSize: number;
    pageCount: number;
    appliedVersionId: string | null;
};

export type SurveyResponseExportRequest = SurveyResponseFilters & {
    surveyId: string;
    maximumResponseCount?: number;
};

export type SurveyResponseExportPreparation =
    | {
          status: 'ready';
          survey: SelectSurvey;
          versions: SelectSurveyVersion[];
          questions: SelectSurveyQuestion[];
          responseIds: string[];
          appliedVersionId: string | null;
      }
    | {
          status: 'too_large';
          reason: 'responses';
      };

export type SurveyResponseExportRow = SurveyResponseDetail;

export type SurveyResults = {
    survey: SelectSurvey;
    versions: SelectSurveyVersion[];
    questions: SelectSurveyQuestion[];
    responses: Array<{
        response: SelectSurveyResponse;
        assignment: SelectSurveyAssignment | null;
        answers: SelectSurveyAnswer[];
    }>;
    numericAggregates: SurveyNumericAggregate[];
};

type SurveyMembershipRow = {
    accountId: string;
    userId: string;
};

function uniqueStrings(values: string[]) {
    return Array.from(new Set(values));
}

function normalizeText(value: string, label: string) {
    const normalized = value.trim();
    if (!normalized) {
        throw new Error(`${label} is required`);
    }
    return normalized;
}

function targetKey(recipient: SurveyRecipient) {
    const accountId = normalizeText(recipient.accountId, 'accountId');
    const userId = recipient.userId?.trim() || null;
    return userId
        ? `account:${accountId}:user:${userId}`
        : `account:${accountId}`;
}

function recipientMembershipKey(row: SurveyRecipient) {
    return `${row.accountId}:${row.userId ?? ''}`;
}

function normalizeRecipients(recipients: SurveyRecipient[]) {
    const normalized = new Map<string, SurveyRecipient>();
    for (const recipient of recipients) {
        const accountId = recipient.accountId.trim();
        const userId = recipient.userId?.trim() || null;
        if (!accountId) continue;
        normalized.set(recipientMembershipKey({ accountId, userId }), {
            accountId,
            userId,
        });
    }
    return Array.from(normalized.values());
}

function normalizeAudience(audience: SurveySendAudience): SurveySendAudience {
    switch (audience.type) {
        case 'accounts':
            return {
                type: 'accounts',
                accountIds: uniqueStrings(
                    audience.accountIds.map((id) => id.trim()).filter(Boolean),
                ),
            };
        case 'users':
            return {
                type: 'users',
                userIds: uniqueStrings(
                    audience.userIds.map((id) => id.trim()).filter(Boolean),
                ),
                accountIds: audience.accountIds
                    ? uniqueStrings(
                          audience.accountIds
                              .map((id) => id.trim())
                              .filter(Boolean),
                      )
                    : undefined,
            };
        case 'explicit':
            return {
                type: 'explicit',
                recipients: normalizeRecipients(audience.recipients),
            };
    }
}

function validateQuestionSettings(
    type: SurveyQuestionType,
    settings: SurveyQuestionSettings,
) {
    if (settings.type !== type) {
        throw new Error(`Question settings type must match ${type}`);
    }

    if (type === 'opinion_scale') {
        if (settings.type !== 'opinion_scale') {
            throw new Error('Opinion scale settings are required');
        }
        if (
            !Number.isInteger(settings.min) ||
            !Number.isInteger(settings.max) ||
            settings.min < 0 ||
            settings.max > 10 ||
            settings.min >= settings.max
        ) {
            throw new Error(
                'Opinion scale bounds must be integers from 0 to 10',
            );
        }
        if (
            settings.step !== undefined &&
            (!Number.isInteger(settings.step) ||
                settings.step < 1 ||
                settings.step > settings.max - settings.min ||
                (settings.max - settings.min) % settings.step !== 0)
        ) {
            throw new Error(
                'Opinion scale step must evenly divide the configured bounds',
            );
        }
    }

    if (type === 'long_text') {
        if (settings.type !== 'long_text') {
            throw new Error('Long text settings are required');
        }
        if (isChoiceFormat(settings.format)) {
            const options = settings.options ?? [];
            if (
                options.length < 2 ||
                options.length > 50 ||
                new Set(options).size !== options.length ||
                options.some(
                    (o) => !o.trim() || o !== o.trim() || o.length > 200,
                )
            )
                throw new Error('Unesi od 2 do 50 različitih mogućnosti.');
        }
        if (
            settings.maxLength !== undefined &&
            (!Number.isInteger(settings.maxLength) || settings.maxLength < 1)
        ) {
            throw new Error('Long text maxLength must be a positive integer');
        }
    }

    if (type === 'contact_info') {
        if (settings.type !== 'contact_info') {
            throw new Error('Contact info settings are required');
        }
        if (
            settings.fields.length === 0 ||
            new Set(settings.fields).size !== settings.fields.length
        ) {
            throw new Error(
                'Contact info questions require at least one field',
            );
        }
    }
}

export function validateSurveyQuestions(questions: SurveyQuestionInput[]) {
    if (questions.length === 0) {
        throw new Error('Survey requires at least one question');
    }

    if (questions.length > 50)
        throw new Error('Anketa može imati najviše 50 pitanja.');
    const keys = new Set<string>();
    const earlier = new Map<string, SurveyQuestionSettings>();
    return questions.map((question, index) => {
        const key = normalizeText(question.key, 'question key');
        if (keys.has(key)) {
            throw new Error(`Duplicate question key: ${key}`);
        }
        const condition = question.settings.showWhen;
        if (condition) {
            const parent = earlier.get(condition.questionKey);
            const valid =
                'equals' in condition
                    ? parent?.type === 'long_text' &&
                      parent.format === 'single_choice' &&
                      parent.options?.includes(condition.equals)
                    : parent?.type === 'opinion_scale' &&
                      Number.isInteger(condition.atMost) &&
                      condition.atMost >= parent.min &&
                      condition.atMost <= parent.max;
            if (!valid)
                throw new Error(
                    `Provjeri uvjet prikaza za pitanje ${index + 1}. Odaberi ranije pitanje i postojeći odgovor.`,
                );
        }
        earlier.set(key, question.settings);
        keys.add(key);
        validateQuestionSettings(question.type, question.settings);
        return {
            ...question,
            key,
            title: normalizeText(question.title, 'question title'),
            description: question.description?.trim() || null,
            sortOrder: index + 1,
            required: question.required ?? false,
            scoreMetadata: question.scoreMetadata ?? {},
        };
    });
}

export async function createSurveyDefinition(input: SurveyDefinitionInput) {
    const normalizedQuestions = validateSurveyQuestions(input.questions);
    const surveyId = randomUUID();
    const versionId = randomUUID();
    const now = new Date();

    await storage().transaction(async (tx) => {
        await tx.insert(surveys).values({
            id: surveyId,
            key: normalizeText(input.key, 'survey key'),
            title: normalizeText(input.title, 'survey title'),
            description: input.description?.trim() || null,
            category: input.category?.trim() || 'general',
            status: 'draft',
            metadata: input.metadata ?? {},
            createdByUserId: input.createdByUserId ?? null,
            createdAt: now,
            updatedAt: now,
        });
        await tx.insert(surveyVersions).values({
            id: versionId,
            surveyId,
            versionNumber: 1,
            status: 'draft',
            title: normalizeText(input.title, 'survey title'),
            description: input.description?.trim() || null,
            introTitle: input.introTitle?.trim() || null,
            introDescription: input.introDescription?.trim() || null,
            thankYouTitle: input.thankYouTitle?.trim() || null,
            thankYouDescription: input.thankYouDescription?.trim() || null,
            metadata: input.metadata ?? {},
            createdAt: now,
            updatedAt: now,
        });
        await tx.insert(surveyQuestions).values(
            normalizedQuestions.map((question) => ({
                id: randomUUID(),
                versionId,
                key: question.key,
                type: question.type,
                title: question.title,
                description: question.description,
                sortOrder: question.sortOrder,
                required: question.required,
                settings: question.settings,
                scoreMetadata: question.scoreMetadata,
                createdAt: now,
            })),
        );
    });

    return { surveyId, versionId };
}

export async function getSurveyByKey(key: string) {
    return await storage().query.surveys.findFirst({
        where: eq(surveys.key, key),
    });
}

export async function getSurveyById(id: string) {
    return await storage().query.surveys.findFirst({
        where: eq(surveys.id, id),
    });
}

export async function getSurveyVersion(versionId: string) {
    return await storage().query.surveyVersions.findFirst({
        where: eq(surveyVersions.id, versionId),
    });
}

export async function getSurveyQuestions(versionId: string) {
    return await storage().query.surveyQuestions.findMany({
        where: eq(surveyQuestions.versionId, versionId),
        orderBy: asc(surveyQuestions.sortOrder),
    });
}

export async function createSurveyDraftVersion(
    surveyId: string,
    input: SurveyVersionDefinitionInput,
) {
    const normalizedQuestions = validateSurveyQuestions(input.questions);
    const versionId = randomUUID();
    const now = new Date();

    return await storage().transaction(async (tx) => {
        const [survey] = await tx
            .select({ id: surveys.id })
            .from(surveys)
            .where(eq(surveys.id, surveyId))
            .limit(1)
            .for('update');
        if (!survey) {
            throw new Error('Survey not found');
        }
        const [latestVersion] = await tx
            .select({
                versionNumber: surveyVersions.versionNumber,
            })
            .from(surveyVersions)
            .where(eq(surveyVersions.surveyId, surveyId))
            .orderBy(desc(surveyVersions.versionNumber))
            .limit(1);
        const versionNumber = (latestVersion?.versionNumber ?? 0) + 1;

        await tx.insert(surveyVersions).values({
            id: versionId,
            surveyId,
            versionNumber,
            status: 'draft',
            title: normalizeText(input.title, 'survey title'),
            description: input.description?.trim() || null,
            introTitle: input.introTitle?.trim() || null,
            introDescription: input.introDescription?.trim() || null,
            thankYouTitle: input.thankYouTitle?.trim() || null,
            thankYouDescription: input.thankYouDescription?.trim() || null,
            metadata: input.metadata ?? {},
            createdAt: now,
            updatedAt: now,
        });
        await tx.insert(surveyQuestions).values(
            normalizedQuestions.map((question) => ({
                id: randomUUID(),
                versionId,
                key: question.key,
                type: question.type,
                title: question.title,
                description: question.description,
                sortOrder: question.sortOrder,
                required: question.required,
                settings: question.settings,
                scoreMetadata: question.scoreMetadata,
                createdAt: now,
            })),
        );

        return {
            versionId,
            versionNumber,
        };
    });
}

export async function updateSurveyDraftVersion({
    definition,
    surveyId,
    versionId,
}: {
    definition: SurveyVersionDefinitionInput;
    surveyId: string;
    versionId: string;
}) {
    const normalizedQuestions = validateSurveyQuestions(definition.questions);
    const now = new Date();

    return await storage().transaction(async (tx) => {
        const [survey] = await tx
            .select({ id: surveys.id })
            .from(surveys)
            .where(eq(surveys.id, surveyId))
            .limit(1)
            .for('update');
        if (!survey) {
            throw new Error('Survey not found');
        }
        const [version] = await tx
            .select()
            .from(surveyVersions)
            .where(
                and(
                    eq(surveyVersions.id, versionId),
                    eq(surveyVersions.surveyId, surveyId),
                ),
            )
            .limit(1)
            .for('update');
        if (!version) {
            throw new Error('Survey version not found');
        }
        if (version.status !== 'draft') {
            throw new Error('Only draft survey versions can be edited');
        }

        const send = await tx
            .select({ id: surveySends.id })
            .from(surveySends)
            .where(eq(surveySends.versionId, versionId))
            .limit(1);
        const assignment = await tx
            .select({ id: surveyAssignments.id })
            .from(surveyAssignments)
            .where(eq(surveyAssignments.versionId, versionId))
            .limit(1);
        const response = await tx
            .select({ id: surveyResponses.id })
            .from(surveyResponses)
            .where(eq(surveyResponses.versionId, versionId))
            .limit(1);
        if (send.length > 0 || assignment.length > 0 || response.length > 0) {
            throw new Error(
                'Survey versions with operational history cannot be edited',
            );
        }

        const normalizedTitle = normalizeText(definition.title, 'survey title');
        const normalizedDescription = definition.description?.trim() || null;
        await tx
            .update(surveyVersions)
            .set({
                title: normalizedTitle,
                description: normalizedDescription,
                introTitle: definition.introTitle?.trim() || null,
                introDescription: definition.introDescription?.trim() || null,
                thankYouTitle: definition.thankYouTitle?.trim() || null,
                thankYouDescription:
                    definition.thankYouDescription?.trim() || null,
                metadata: definition.metadata ?? version.metadata,
                updatedAt: now,
            })
            .where(eq(surveyVersions.id, versionId));

        await tx
            .delete(surveyQuestions)
            .where(eq(surveyQuestions.versionId, versionId));
        await tx.insert(surveyQuestions).values(
            normalizedQuestions.map((question) => ({
                id: randomUUID(),
                versionId,
                key: question.key,
                type: question.type,
                title: question.title,
                description: question.description,
                sortOrder: question.sortOrder,
                required: question.required,
                settings: question.settings,
                scoreMetadata: question.scoreMetadata,
                createdAt: now,
            })),
        );

        if (version.versionNumber === 1) {
            await tx
                .update(surveys)
                .set({
                    title: normalizedTitle,
                    description: normalizedDescription,
                    updatedAt: now,
                })
                .where(
                    and(
                        eq(surveys.id, surveyId),
                        eq(surveys.status, 'draft'),
                        sql`${surveys.activeVersionId} is null`,
                    ),
                );
        }

        return {
            surveyId,
            versionId,
            versionNumber: version.versionNumber,
        };
    });
}

export async function duplicateSurveyDefinition(
    input: DuplicateSurveyDefinitionInput,
) {
    const surveyId = randomUUID();
    const versionId = randomUUID();
    const now = new Date();

    return await storage().transaction(async (tx) => {
        const [sourceVersion] = await tx
            .select()
            .from(surveyVersions)
            .where(
                and(
                    eq(surveyVersions.id, input.sourceVersionId),
                    eq(surveyVersions.surveyId, input.sourceSurveyId),
                ),
            )
            .limit(1)
            .for('update');
        if (!sourceVersion) {
            throw new Error('Source survey version not found');
        }

        const sourceSurvey = await tx
            .select()
            .from(surveys)
            .where(eq(surveys.id, input.sourceSurveyId))
            .limit(1);
        const sourceQuestions = await tx
            .select()
            .from(surveyQuestions)
            .where(eq(surveyQuestions.versionId, sourceVersion.id))
            .orderBy(asc(surveyQuestions.sortOrder));
        const source = sourceSurvey[0];
        if (!source) {
            throw new Error('Source survey not found');
        }
        if (sourceQuestions.length === 0) {
            throw new Error('Source survey version has no questions');
        }

        const key = normalizeText(input.key, 'survey key');
        const title = normalizeText(input.title, 'survey title');
        await tx.insert(surveys).values({
            id: surveyId,
            key,
            title,
            description: sourceVersion.description,
            category: source.category,
            status: 'draft',
            activeVersionId: null,
            metadata: source.metadata,
            createdByUserId: input.createdByUserId ?? null,
            createdAt: now,
            updatedAt: now,
            archivedAt: null,
        });
        await tx.insert(surveyVersions).values({
            id: versionId,
            surveyId,
            versionNumber: 1,
            status: 'draft',
            title,
            description: sourceVersion.description,
            introTitle: sourceVersion.introTitle,
            introDescription: sourceVersion.introDescription,
            thankYouTitle: sourceVersion.thankYouTitle,
            thankYouDescription: sourceVersion.thankYouDescription,
            metadata: sourceVersion.metadata,
            createdAt: now,
            updatedAt: now,
            publishedAt: null,
            archivedAt: null,
        });
        await tx.insert(surveyQuestions).values(
            sourceQuestions.map((question) => ({
                id: randomUUID(),
                versionId,
                key: question.key,
                type: question.type,
                title: question.title,
                description: question.description,
                sortOrder: question.sortOrder,
                required: question.required,
                settings: question.settings,
                scoreMetadata: question.scoreMetadata,
                createdAt: now,
            })),
        );

        return {
            surveyId,
            versionId,
            versionNumber: 1,
            sourceSurveyId: source.id,
            sourceVersionId: sourceVersion.id,
            sourceVersionNumber: sourceVersion.versionNumber,
        };
    });
}

export async function publishSurveyVersion({
    surveyId,
    versionId,
}: {
    surveyId: string;
    versionId: string;
}) {
    const now = new Date();
    await storage().transaction(async (tx) => {
        const [survey] = await tx
            .select({ id: surveys.id })
            .from(surveys)
            .where(eq(surveys.id, surveyId))
            .limit(1)
            .for('update');
        if (!survey) {
            throw new Error('Survey not found');
        }
        const [version] = await tx
            .select()
            .from(surveyVersions)
            .where(
                and(
                    eq(surveyVersions.id, versionId),
                    eq(surveyVersions.surveyId, surveyId),
                ),
            )
            .limit(1)
            .for('update');
        if (!version) {
            throw new Error('Survey version not found');
        }
        if (version.status !== 'draft') {
            throw new Error('Only draft survey versions can be published');
        }
        const questions = await tx
            .select({ id: surveyQuestions.id })
            .from(surveyQuestions)
            .where(eq(surveyQuestions.versionId, versionId))
            .limit(1);
        if (questions.length === 0) {
            throw new Error(
                'Cannot publish a survey version without questions',
            );
        }

        await tx
            .update(surveyVersions)
            .set({
                status: 'archived',
                archivedAt: now,
                updatedAt: now,
            })
            .where(
                and(
                    eq(surveyVersions.surveyId, surveyId),
                    eq(surveyVersions.status, 'published'),
                ),
            );
        await tx
            .update(surveyVersions)
            .set({
                status: 'published',
                publishedAt: now,
                archivedAt: null,
                updatedAt: now,
            })
            .where(eq(surveyVersions.id, versionId));
        await tx
            .update(surveys)
            .set({
                status: 'published',
                activeVersionId: versionId,
                title: version.title,
                description: version.description,
                updatedAt: now,
                archivedAt: null,
            })
            .where(eq(surveys.id, surveyId));
    });
}

export async function setSurveyPaused(surveyId: string, paused: boolean) {
    await storage()
        .update(surveys)
        .set({
            updatedAt: new Date(),
            metadata: sql`jsonb_set(${surveys.metadata},'{paused}',to_jsonb(${paused}::boolean))`,
        })
        .where(and(eq(surveys.id, surveyId), eq(surveys.status, 'published')));
}

export async function closeSurveyAssignments(surveyId: string) {
    const survey = await getSurveyById(surveyId);
    if (!survey || survey.key === advent2026SurveyKey)
        throw new Error('Ovu anketu nije moguće zatvoriti ručno.');
    await storage()
        .update(surveyAssignments)
        .set({
            status: 'canceled',
            canceledAt: new Date(),
            updatedAt: new Date(),
        })
        .where(
            and(
                eq(surveyAssignments.surveyId, surveyId),
                inArray(surveyAssignments.status, ['pending', 'started']),
            ),
        );
}

export async function archiveSurvey(surveyId: string) {
    const now = new Date();
    await storage().transaction(async (tx) => {
        await tx
            .update(surveys)
            .set({
                status: 'archived',
                archivedAt: now,
                updatedAt: now,
            })
            .where(eq(surveys.id, surveyId));
        await tx
            .update(surveyVersions)
            .set({
                status: 'archived',
                archivedAt: now,
                updatedAt: now,
            })
            .where(eq(surveyVersions.surveyId, surveyId));
    });
}

export async function getPublishedSurveyVersionByKey(key: string) {
    const survey = await getSurveyByKey(key);
    if (!survey?.activeVersionId || survey.status !== 'published') {
        return null;
    }
    const version = await getSurveyVersion(survey.activeVersionId);
    if (version?.status !== 'published') {
        return null;
    }
    const questions = await getSurveyQuestions(version.id);
    return { survey, version, questions };
}

type SurveyListPosition = { id: string; sortAt: string };
type SurveyListPage = { limit: number; after?: SurveyListPosition };

export async function listSurveysAdmin(page?: SurveyListPage) {
    const surveyRows = await storage().query.surveys.findMany({
        extras: {
            sortAt: sql<string>`to_char(${surveys.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                'sort_at',
            ),
        },
        where: page?.after
            ? sql`(${surveys.updatedAt}, ${surveys.id}) < (${page.after.sortAt}::timestamp, ${page.after.id})`
            : undefined,
        orderBy: [desc(surveys.updatedAt), desc(surveys.id)],
        limit: page ? page.limit + 1 : undefined,
    });

    if (surveyRows.length === 0) return [];

    const surveyIds = surveyRows.map((survey) => survey.id);
    const [versions, assignmentCounts, responseCounts] = await Promise.all([
        storage().query.surveyVersions.findMany({
            where: inArray(surveyVersions.surveyId, surveyIds),
            orderBy: desc(surveyVersions.versionNumber),
        }),
        storage()
            .select({ id: surveyAssignments.surveyId, count: count() })
            .from(surveyAssignments)
            .where(inArray(surveyAssignments.surveyId, surveyIds))
            .groupBy(surveyAssignments.surveyId),
        storage()
            .select({ id: surveyResponses.surveyId, count: count() })
            .from(surveyResponses)
            .where(inArray(surveyResponses.surveyId, surveyIds))
            .groupBy(surveyResponses.surveyId),
    ]);
    const versionsBySurvey = new Map<string, SelectSurveyVersion[]>();
    for (const version of versions) {
        const values = versionsBySurvey.get(version.surveyId);
        if (values) values.push(version);
        else versionsBySurvey.set(version.surveyId, [version]);
    }
    const assignmentsBySurvey = new Map(
        assignmentCounts.map(({ id, count }) => [id, count]),
    );
    const responsesBySurvey = new Map(
        responseCounts.map(({ id, count }) => [id, count]),
    );

    return surveyRows.map(({ sortAt, ...survey }) => ({
        survey,
        versions: versionsBySurvey.get(survey.id) ?? [],
        assignmentCount: assignmentsBySurvey.get(survey.id) ?? 0,
        responseCount: responsesBySurvey.get(survey.id) ?? 0,
        sortAt,
    }));
}

async function membershipRowsForAudience(audience: SurveySendAudience) {
    const normalized = normalizeAudience(audience);

    if (normalized.type === 'accounts') {
        if (normalized.accountIds.length === 0) {
            return { rows: [], explicitCount: 0, unmatchedCount: 0 };
        }
        const rows = await storage()
            .select({
                accountId: accountUsers.accountId,
                userId: accountUsers.userId,
            })
            .from(accountUsers)
            .where(inArray(accountUsers.accountId, normalized.accountIds));
        return {
            rows,
            explicitCount: 0,
            unmatchedCount:
                normalized.accountIds.length -
                new Set(rows.map((r) => r.accountId)).size,
        };
    }

    if (normalized.type === 'users') {
        if (normalized.userIds.length === 0) {
            return { rows: [], explicitCount: 0, unmatchedCount: 0 };
        }
        const rows = await storage()
            .select({
                accountId: accountUsers.accountId,
                userId: accountUsers.userId,
            })
            .from(accountUsers)
            .where(
                normalized.accountIds && normalized.accountIds.length > 0
                    ? and(
                          inArray(accountUsers.userId, normalized.userIds),
                          inArray(
                              accountUsers.accountId,
                              normalized.accountIds,
                          ),
                      )
                    : inArray(accountUsers.userId, normalized.userIds),
            );
        return {
            rows,
            explicitCount: 0,
            unmatchedCount:
                normalized.userIds.length -
                new Set(rows.map((r) => r.userId)).size,
        };
    }

    const recipients = normalized.recipients;
    const accountOnlyRecipients = recipients.filter(
        (recipient) => !recipient.userId,
    );
    const userRecipients = recipients.filter(
        (recipient): recipient is { accountId: string; userId: string } =>
            Boolean(recipient.userId),
    );
    const userIds = uniqueStrings(
        userRecipients.map((recipient) => recipient.userId),
    );
    const accountIds = uniqueStrings(
        userRecipients.map((recipient) => recipient.accountId),
    );
    const memberships =
        userIds.length > 0 && accountIds.length > 0
            ? await storage()
                  .select({
                      accountId: accountUsers.accountId,
                      userId: accountUsers.userId,
                  })
                  .from(accountUsers)
                  .where(
                      and(
                          inArray(accountUsers.userId, userIds),
                          inArray(accountUsers.accountId, accountIds),
                      ),
                  )
            : [];
    const membershipKeys = new Set(
        memberships.map((membership) => recipientMembershipKey(membership)),
    );
    const matchedUserRows = userRecipients.filter((recipient) =>
        membershipKeys.has(recipientMembershipKey(recipient)),
    );
    const validAccounts = accountOnlyRecipients.length
        ? new Set(
              (
                  await storage()
                      .select({ id: accountUsers.accountId })
                      .from(accountUsers)
                      .where(
                          inArray(
                              accountUsers.accountId,
                              accountOnlyRecipients.map((r) => r.accountId),
                          ),
                      )
              ).map((row) => row.id),
          )
        : new Set<string>();
    const validShared = accountOnlyRecipients.filter((r) =>
        validAccounts.has(r.accountId),
    );
    const unmatchedCount =
        userRecipients.length -
        matchedUserRows.length +
        accountOnlyRecipients.length -
        validShared.length;

    return {
        rows: [
            ...validShared.map((recipient) => ({
                accountId: recipient.accountId,
                userId: '',
            })),
            ...matchedUserRows,
        ],
        explicitCount: recipients.length,
        unmatchedCount,
    };
}

function previewFromRows({
    audienceType,
    explicitCount = 0,
    rows,
    unmatchedCount = 0,
}: {
    audienceType: SurveySendAudience['type'];
    explicitCount?: number;
    rows: SurveyMembershipRow[];
    unmatchedCount?: number;
}): SurveyAudiencePreview {
    const recipients = normalizeRecipients(
        rows.map((row) => ({
            accountId: row.accountId,
            userId: row.userId || null,
        })),
    );
    return {
        audienceType,
        targetCount: recipients.length,
        accountCount: new Set(recipients.map((row) => row.accountId)).size,
        userCount: new Set(
            recipients.flatMap((row) => (row.userId ? [row.userId] : [])),
        ).size,
        explicitRecipientCount: explicitCount,
        unmatchedRecipientCount: unmatchedCount,
        recipients,
    };
}

export async function previewSurveyAudience(audience: SurveySendAudience) {
    const normalized = normalizeAudience(audience);
    const { rows, explicitCount, unmatchedCount } =
        await membershipRowsForAudience(normalized);
    return previewFromRows({
        audienceType: normalized.type,
        rows,
        explicitCount,
        unmatchedCount,
    });
}

async function resolvePublishedSurveyVersion({
    surveyId,
    surveyKey,
    versionId,
}: {
    surveyId?: string;
    surveyKey?: string;
    versionId?: string;
}) {
    if (versionId) {
        const version = await getSurveyVersion(versionId);
        if (version?.status !== 'published') {
            throw new Error('Published survey version not found');
        }
        const survey = await getSurveyById(version.surveyId);
        if (
            survey?.status !== 'published' ||
            survey.activeVersionId !== version.id ||
            (surveyId && surveyId !== survey.id) ||
            (surveyKey && surveyKey !== survey.key)
        ) {
            throw new Error('Published survey not found');
        }
        return { survey, version };
    }

    const survey =
        surveyId !== undefined
            ? await getSurveyById(surveyId)
            : surveyKey !== undefined
              ? await getSurveyByKey(surveyKey)
              : undefined;
    if (!survey?.activeVersionId || survey.status !== 'published') {
        throw new Error('Published survey not found');
    }
    const version = await getSurveyVersion(survey.activeVersionId);
    if (version?.status !== 'published') {
        throw new Error('Published survey version not found');
    }
    return { survey, version };
}

function assertAdventGiftSurveyCanSend(contextKey: string) {
    if (
        contextKey !== advent2026SurveyContextKey ||
        Date.now() < advent2026EndsAt
    ) {
        throw new Error(
            'Anketu možeš poslati nakon završetka adventskog kalendara.',
        );
    }
}

export async function createSurveyAssignments({
    context = {},
    contextKey,
    expiresAt,
    recipients,
    sendId,
    surveyId,
    surveyKey,
    versionId,
}: {
    context?: SurveyAssignmentContext;
    contextKey: string;
    expiresAt?: Date | null;
    recipients: SurveyRecipient[];
    sendId?: string | null;
    surveyId?: string;
    surveyKey?: string;
    versionId?: string;
}): Promise<SurveyAssignmentResult> {
    const { survey, version } = await resolvePublishedSurveyVersion({
        surveyId,
        surveyKey,
        versionId,
    });
    return insertAssignments({
        survey,
        version,
        recipients,
        context,
        contextKey,
        sendId,
        expiresAt,
    });
}

async function insertAssignments({
    survey,
    version,
    recipients,
    context,
    contextKey,
    sendId,
    expiresAt,
    tx,
}: {
    survey: SelectSurvey;
    version: SelectSurveyVersion;
    recipients: SurveyRecipient[];
    context: SurveyAssignmentContext;
    contextKey: string;
    sendId?: string | null;
    expiresAt?: Date | null;
    tx?: AccountDeletionFenceTransaction;
}): Promise<SurveyAssignmentResult> {
    if (survey.metadata.paused === true)
        throw new Error('Slanje ankete je pauzirano.');
    const isAdventGiftSurvey = survey.key === advent2026SurveyKey;
    if (isAdventGiftSurvey) {
        assertAdventGiftSurveyCanSend(contextKey);
    }
    const normalizedRecipients = normalizeRecipients(recipients);
    const assignments: SurveyAssignmentSummary[] = [];
    const now = new Date();

    // Acquire account locks in the same order across concurrent Advent campaigns.
    if (isAdventGiftSurvey)
        normalizedRecipients.sort((a, b) =>
            a.accountId.localeCompare(b.accountId),
        );
    for (const recipient of normalizedRecipients) {
        const insertRow = {
            id: randomUUID(),
            surveyId: survey.id,
            versionId: version.id,
            sendId: sendId ?? null,
            accountId: recipient.accountId,
            userId: recipient.userId ?? null,
            targetKey: targetKey(recipient),
            contextKey: normalizeText(contextKey, 'contextKey'),
            status: 'pending' as const,
            context,
            expiresAt: isAdventGiftSurvey ? null : (expiresAt ?? null),
            createdAt: now,
            updatedAt: now,
        };
        const findExisting = (
            db: ReturnType<typeof storage> | AccountDeletionFenceTransaction,
        ) =>
            db.query.surveyAssignments.findFirst({
                where: and(
                    eq(surveyAssignments.surveyId, survey.id),
                    isAdventGiftSurvey
                        ? undefined
                        : eq(surveyAssignments.versionId, version.id),
                    eq(surveyAssignments.targetKey, insertRow.targetKey),
                    eq(surveyAssignments.contextKey, insertRow.contextKey),
                ),
            });
        const create = async (
            db: ReturnType<typeof storage> | AccountDeletionFenceTransaction,
        ) => {
            const [inserted] = await db
                .insert(surveyAssignments)
                .values(insertRow)
                .onConflictDoNothing()
                .returning();
            if (inserted) {
                return { assignment: inserted, duplicate: false };
            }
            const existing = await findExisting(db);
            return existing ? { assignment: existing, duplicate: true } : null;
        };
        const assignment = isAdventGiftSurvey
            ? await withAccountDeletionFenceTransaction(
                  recipient.accountId,
                  async (db) => {
                      if (
                          recipient.userId ||
                          !(await hasPendingAdventPhysicalGift(
                              recipient.accountId,
                              db,
                              advent2026CalendarId,
                          ))
                      ) {
                          return null;
                      }
                      const existing = await findExisting(db);
                      return existing
                          ? { assignment: existing, duplicate: true }
                          : create(db);
                  },
                  tx,
              )
            : await create(tx ?? storage());
        if (assignment) assignments.push(assignment);
    }

    return {
        assignments,
        createdCount: assignments.filter((item) => !item.duplicate).length,
        skippedDuplicateCount: assignments.filter((item) => item.duplicate)
            .length,
    };
}

export async function adventGiftSurveyRecipients(onlyNew = true) {
    const gifts = await getAdventPhysicalGifts(advent2026CalendarId);
    const assigned = onlyNew
        ? await storage()
              .select({ accountId: surveyAssignments.accountId })
              .from(surveyAssignments)
              .innerJoin(surveys, eq(surveys.id, surveyAssignments.surveyId))
              .where(
                  and(
                      eq(surveys.key, advent2026SurveyKey),
                      eq(
                          surveyAssignments.contextKey,
                          advent2026SurveyContextKey,
                      ),
                  ),
              )
        : [];
    const existing = new Set(assigned.map((item) => item.accountId));
    return gifts
        .filter((gift) => !gift.fulfilledAt && !existing.has(gift.accountId))
        .map(({ accountId }) => ({ accountId }));
}

export async function createSurveySend({
    requestId,
    expectedDestinations,
    expectedRecipients,
    audience,
    channelPolicy,
    context = {},
    contextKey,
    createdByUserId,
    createdFromAccountId,
    expiresAt,
    metadata = {},
    name,
    scheduledAt,
    surveyId,
    surveyKey,
    versionId,
}: {
    requestId?: string;
    expectedDestinations?: Awaited<ReturnType<typeof surveyDestinations>>;
    expectedRecipients?: SurveyRecipient[];
    audience: SurveySendAudience;
    channelPolicy: SurveySendChannelPolicy;
    context?: SurveyAssignmentContext;
    contextKey: string;
    createdByUserId?: string | null;
    createdFromAccountId?: string | null;
    expiresAt?: Date | null;
    metadata?: Record<string, unknown>;
    name: string;
    scheduledAt?: Date | null;
    surveyId?: string;
    surveyKey?: string;
    versionId?: string;
}): Promise<SurveySendResult> {
    const { survey, version } = await resolvePublishedSurveyVersion({
        surveyId,
        surveyKey,
        versionId,
    });
    const isAdventGiftSurvey = survey.key === advent2026SurveyKey;
    if (isAdventGiftSurvey) {
        assertAdventGiftSurveyCanSend(contextKey);
        if (!channelPolicy.inApp || channelPolicy.email) {
            throw new Error(
                'Anketa za adventski poklon šalje se u aplikaciji.',
            );
        }
    }
    if (survey.metadata.paused === true)
        throw new Error('Slanje ankete je pauzirano.');
    const normalizedAudience: SurveySendAudience = isAdventGiftSurvey
        ? {
              type: 'explicit',
              recipients: await adventGiftSurveyRecipients(
                  Boolean(expectedDestinations),
              ),
          }
        : normalizeAudience(audience);
    const preview = await previewSurveyAudience(normalizedAudience);
    if (!channelPolicy.inApp && !channelPolicy.email)
        throw new Error('Odaberi barem jedan kanal.');
    if (!preview.targetCount || preview.unmatchedRecipientCount)
        throw new Error(
            'Provjeri primatelje. Svi moraju pripadati odabranim računima.',
        );
    if (
        expectedRecipients &&
        JSON.stringify(preview.recipients.map(targetKey).sort()) !==
            JSON.stringify(expectedRecipients.map(targetKey).sort())
    )
        throw new Error('Publika se promijenila. Ponovi pregled.');
    const sendId = requestId ?? randomUUID();
    const now = new Date();
    if (!isAdventGiftSurvey && scheduledAt && scheduledAt > now)
        throw new Error('Zakazano slanje još nije dostupno.');
    if (!isAdventGiftSurvey && expiresAt && expiresAt <= now)
        throw new Error('Rok ankete mora biti u budućnosti.');

    return storage().transaction(async (tx) => {
        const [current] = await tx
            .select()
            .from(surveys)
            .where(eq(surveys.id, survey.id))
            .for('update');
        if (
            current?.status !== 'published' ||
            current.activeVersionId !== version.id ||
            current.metadata.paused === true
        )
            throw new Error('Provjeri objavljenu verziju ankete.');
        if (
            expectedDestinations &&
            JSON.stringify(await surveyDestinations(preview.recipients, tx)) !==
                JSON.stringify(expectedDestinations)
        )
            throw new Error('Publika se promijenila. Ponovi pregled.');
        const [send] = await tx
            .insert(surveySends)
            .values({
                id: sendId,
                surveyId: survey.id,
                versionId: version.id,
                status: 'draft',
                name: normalizeText(name, 'send name'),
                audience: normalizedAudience,
                channelPolicy,
                contextKey: normalizeText(contextKey, 'contextKey'),
                metadata,
                targetCount: preview.targetCount,
                createdByUserId: createdByUserId ?? null,
                createdFromAccountId: createdFromAccountId ?? null,
                scheduledAt: null,
                sentAt: null,
                createdAt: now,
                updatedAt: now,
            })
            .onConflictDoNothing()
            .returning();
        if (!send)
            throw new Error(
                'Slanje je već pokrenuto. Provjeri povijest slanja.',
            );

        const assignmentResult = await insertAssignments({
            tx,
            survey,
            version,
            context,
            contextKey,
            expiresAt,
            recipients: preview.recipients,
            sendId,
        });
        if (
            expectedDestinations &&
            (assignmentResult.createdCount !== preview.targetCount ||
                assignmentResult.skippedDuplicateCount)
        )
            throw new Error('Publika se promijenila. Ponovi pregled.');
        if (!assignmentResult.assignments.length)
            throw new Error('Nema primatelja za odabranu publiku.');
        if (expectedDestinations) {
            const byTarget = new Map(
                expectedDestinations.map((d) => [targetKey(d), d]),
            );
            const tasks: (typeof surveySendDeliveries.$inferInsert)[] = [];
            for (const {
                assignment,
                duplicate,
            } of assignmentResult.assignments) {
                if (duplicate) continue;
                const destination = byTarget.get(assignment.targetKey);
                if (!destination) throw new Error('Provjeri primatelje.');
                const base = {
                    sendId,
                    assignmentId: assignment.id,
                    accountId: assignment.accountId,
                    userId: assignment.userId,
                    status: 'queued' as const,
                    metadata: { ready: true },
                };
                if (channelPolicy.inApp)
                    tasks.push({
                        ...base,
                        id: randomUUID(),
                        channel: 'in_app',
                    });
                if (channelPolicy.email)
                    for (const email of destination.emails)
                        tasks.push({
                            ...base,
                            id: randomUUID(),
                            channel: 'email',
                            email,
                        });
            }
            for (let i = 0; i < tasks.length; i += 500)
                await tx
                    .insert(surveySendDeliveries)
                    .values(tasks.slice(i, i + 500));
        }
        const [updatedSend] = await tx
            .update(surveySends)
            .set({
                assignedCount: assignmentResult.createdCount,
                skippedDuplicateCount: assignmentResult.skippedDuplicateCount,
                updatedAt: new Date(),
            })
            .where(eq(surveySends.id, sendId))
            .returning();

        return {
            ...assignmentResult,
            send: updatedSend ?? send,
            preview,
        };
    });
}

function assignmentIsExpired(assignment: SelectSurveyAssignment, now: Date) {
    return Boolean(assignment.expiresAt && assignment.expiresAt <= now);
}

function assignmentBelongsToCurrentUser({
    accountId,
    assignment,
    userId,
}: {
    accountId: string;
    assignment: SelectSurveyAssignment;
    userId: string;
}) {
    if (assignment.userId && assignment.userId !== userId) {
        return false;
    }
    if (assignment.accountId && assignment.accountId !== accountId) {
        return false;
    }
    return Boolean(assignment.userId || assignment.accountId);
}

export async function getSurveyAssignmentRuntime({
    accountId,
    assignmentId,
    markOpened = false,
    userId,
}: {
    accountId: string;
    assignmentId: string;
    markOpened?: boolean;
    userId: string;
}): Promise<SurveyRuntimeAssignment | null> {
    const assignment = await storage().query.surveyAssignments.findFirst({
        where: eq(surveyAssignments.id, assignmentId),
    });
    if (!assignment) {
        return null;
    }
    if (!assignmentBelongsToCurrentUser({ accountId, assignment, userId })) {
        return null;
    }

    const now = new Date();
    if (
        ['pending', 'started'].includes(assignment.status) &&
        assignmentIsExpired(assignment, now)
    ) {
        await storage()
            .update(surveyAssignments)
            .set({ status: 'expired', updatedAt: now })
            .where(
                and(
                    eq(surveyAssignments.id, assignment.id),
                    inArray(surveyAssignments.status, ['pending', 'started']),
                ),
            );
        assignment.status = 'expired';
    }

    if (
        markOpened &&
        !assignment.openedAt &&
        ['pending', 'started'].includes(assignment.status)
    ) {
        await storage()
            .update(surveyAssignments)
            .set({ openedAt: now, updatedAt: now })
            .where(
                and(
                    eq(surveyAssignments.id, assignment.id),
                    isNull(surveyAssignments.openedAt),
                    inArray(surveyAssignments.status, ['pending', 'started']),
                ),
            );
        assignment.openedAt = now;
    }

    const [survey, version, questions, response] = await Promise.all([
        getSurveyById(assignment.surveyId),
        getSurveyVersion(assignment.versionId),
        getSurveyQuestions(assignment.versionId),
        storage().query.surveyResponses.findFirst({
            where: eq(surveyResponses.assignmentId, assignment.id),
        }),
    ]);

    if (!survey || !version) {
        return null;
    }

    return {
        assignment,
        survey,
        version,
        questions,
        response: response ?? null,
    };
}

export async function listAssignedSurveysForUser({
    accountId,
    page,
    userId,
}: {
    accountId: string;
    page: SurveyListPage;
    userId: string;
}) {
    return storage().query.surveyAssignments.findMany({
        extras: {
            purpose: sql<
                string | null
            >`(select left(v.description,140) from survey_versions v where v.id=${surveyAssignments.versionId})`.as(
                'survey_purpose',
            ),
            title: sql<string>`(select v.title from survey_versions v where v.id = ${surveyAssignments.versionId})`.as(
                'survey_title',
            ),
            sortAt: sql<string>`to_char(${surveyAssignments.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                'sort_at',
            ),
        },
        where: and(
            eq(surveyAssignments.accountId, accountId),
            sql`${surveyAssignments.status} in ('pending', 'started')`,
            or(
                isNull(surveyAssignments.expiresAt),
                sql`${surveyAssignments.expiresAt} > ${new Date()}`,
            ),
            or(
                isNull(surveyAssignments.userId),
                eq(surveyAssignments.userId, userId),
            ),
            page.after
                ? sql`(${surveyAssignments.createdAt}, ${surveyAssignments.id}) < (${page.after.sortAt}::timestamp, ${page.after.id})`
                : undefined,
        ),
        orderBy: [
            desc(surveyAssignments.createdAt),
            desc(surveyAssignments.id),
        ],
        limit: page.limit + 1,
    });
}

export async function startSurveyAssignment({
    accountId,
    assignmentId,
    userId,
}: {
    accountId: string;
    assignmentId: string;
    userId: string;
}) {
    const runtime = await getSurveyAssignmentRuntime({
        accountId,
        assignmentId,
        userId,
    });
    if (!runtime) return null;
    if (runtime.assignment.status !== 'pending') {
        return runtime.assignment;
    }
    const now = new Date();
    const [updated] = await storage()
        .update(surveyAssignments)
        .set({
            status: 'started',
            startedAt: now,
            context: sql`jsonb_set(${surveyAssignments.context},'{startTrigger}','"answer"'::jsonb)`,
            updatedAt: now,
        })
        .where(
            and(
                eq(surveyAssignments.id, assignmentId),
                eq(surveyAssignments.status, 'pending'),
                or(
                    isNull(surveyAssignments.expiresAt),
                    sql`${surveyAssignments.expiresAt} > ${now}`,
                ),
            ),
        )
        .returning();
    return (
        updated ??
        (await getSurveyAssignmentRuntime({ accountId, assignmentId, userId }))
            ?.assignment ??
        null
    );
}

function answerKey(answer: SurveyAnswerInput) {
    return answer.questionId ?? answer.questionKey ?? '';
}

function isContactAnswer(value: unknown): value is SurveyContactAnswer {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }
    return Object.values(value).every(
        (fieldValue) =>
            fieldValue === undefined || typeof fieldValue === 'string',
    );
}

function normalizeContactAnswer(value: SurveyContactAnswer) {
    const normalized: SurveyContactAnswer = {};
    if (value.firstName?.trim()) normalized.firstName = value.firstName.trim();
    if (value.lastName?.trim()) normalized.lastName = value.lastName.trim();
    if (value.phone?.trim()) normalized.phone = value.phone.trim();
    if (value.email?.trim()) normalized.email = value.email.trim();
    return normalized;
}

function contactHasValue(value: SurveyContactAnswer) {
    return Object.keys(value).length > 0;
}

type ValidatedSurveyAnswer =
    | {
          error: string;
      }
    | {
          skipped: true;
      }
    | {
          numericValue: number;
      }
    | {
          textValue: string;
      }
    | {
          contactValue: SurveyContactAnswer;
      };

function validateAnswerForQuestion(
    question: SelectSurveyQuestion,
    answer: SurveyAnswerInput | undefined,
): ValidatedSurveyAnswer {
    const value = answer?.value;
    if (value === undefined || value === null || value === '') {
        if (question.required) {
            return { error: 'Ovo pitanje je obavezno.' };
        }
        return { skipped: true as const };
    }

    if (question.type === 'opinion_scale') {
        const settings = question.settings;
        if (settings.type !== 'opinion_scale') {
            return { error: 'Pitanje nema valjanu skalu.' };
        }
        const numeric =
            typeof value === 'number'
                ? value
                : typeof value === 'string' && /^\d+$/.test(value)
                  ? Number(value)
                  : Number.NaN;
        if (
            !Number.isInteger(numeric) ||
            numeric < settings.min ||
            numeric > settings.max ||
            (numeric - settings.min) % (settings.step ?? 1) !== 0
        ) {
            return {
                error: `Odaberi jednu od ponuđenih ocjena od ${settings.min} do ${settings.max}.`,
            };
        }
        return { numericValue: numeric };
    }

    if (question.type === 'long_text') {
        const settings = question.settings;
        if (settings.type !== 'long_text')
            return { error: 'Pitanje nema valjane postavke.' };
        if (settings.format === 'multiple_choice') {
            if (
                !Array.isArray(value) ||
                value.some(
                    (item) =>
                        typeof item !== 'string' ||
                        !settings.options?.includes(item),
                ) ||
                new Set(value).size !== value.length
            )
                return { error: 'Odaberi ponuđene mogućnosti.' };
            if (!value.length)
                return question.required
                    ? { error: 'Odaberi barem jednu mogućnost.' }
                    : { skipped: true };
            return { textValue: JSON.stringify(value) };
        }
        if (typeof value !== 'string') {
            return { error: 'Odgovor mora biti tekst.' };
        }
        const textValue = value.trim();
        if (
            textValue &&
            settings.format === 'single_choice' &&
            !settings.options?.includes(textValue)
        )
            return { error: 'Odaberi ponuđenu mogućnost.' };
        if (
            textValue &&
            settings.format === 'postal_code' &&
            !/^\d{5}$/.test(textValue)
        )
            return { error: 'Unesi pet znamenki poštanskog broja.' };
        if (
            settings.format !== 'single_choice' &&
            settings.maxLength &&
            textValue.length > settings.maxLength
        ) {
            return {
                error: `Odgovor može imati najviše ${settings.maxLength} znakova.`,
            };
        }
        if (!textValue && question.required) {
            return { error: 'Ovo pitanje je obavezno.' };
        }
        return textValue ? { textValue } : { skipped: true as const };
    }

    if (!isContactAnswer(value)) {
        return { error: 'Kontakt podaci nisu valjani.' };
    }
    const contactValue = normalizeContactAnswer(value);
    if (question.settings.type !== 'contact_info')
        return { error: 'Kontakt podaci nisu valjani.' };
    const keys = question.settings.fields.map((field) =>
        field === 'first_name'
            ? 'firstName'
            : field === 'last_name'
              ? 'lastName'
              : field,
    );
    if (Object.keys(contactValue).some((key) => !keys.some((k) => k === key)))
        return { error: 'Unesi samo tražene kontakt podatke.' };
    if (
        question.settings.requireAll &&
        (question.required || contactHasValue(contactValue)) &&
        keys.some((key) => !contactValue[key])
    )
        return { error: 'Ispuni sva kontaktna polja.' };
    if (
        contactValue.email &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactValue.email)
    )
        return { error: 'Unesi valjanu adresu e-pošte.' };
    if (!contactHasValue(contactValue)) {
        if (question.required) {
            return { error: 'Unesi barem jedan kontakt podatak.' };
        }
        return { skipped: true as const };
    }
    return { contactValue };
}

export async function submitSurveyResponse({
    accountId,
    answers,
    assignmentId,
    metadata = {},
    userId,
}: {
    accountId: string;
    answers: SurveyAnswerInput[];
    assignmentId: string;
    metadata?: Record<string, unknown>;
    userId: string;
}): Promise<SurveySubmitResult> {
    const runtime = await getSurveyAssignmentRuntime({
        accountId,
        assignmentId,
        userId,
    });
    if (!runtime) {
        return {
            ok: false,
            status: 'not_found',
            message: 'Anketa nije pronađena.',
        };
    }
    if (
        !assignmentBelongsToCurrentUser({
            accountId,
            assignment: runtime.assignment,
            userId,
        })
    ) {
        return {
            ok: false,
            status: 'unauthorized',
            message: 'Nemaš pristup ovoj anketi.',
        };
    }
    if (runtime.assignment.status === 'submitted' || runtime.response) {
        return {
            ok: false,
            status: 'already_submitted',
            message: 'Anketa je već poslana.',
        };
    }
    if (
        runtime.assignment.status === 'expired' ||
        runtime.assignment.status === 'canceled' ||
        assignmentIsExpired(runtime.assignment, new Date())
    ) {
        return {
            ok: false,
            status: 'expired',
            message: 'Ova anketa više nije aktivna.',
        };
    }

    const answersByKey = new Map(
        answers.map((answer) => [answerKey(answer), answer]),
    );
    const fieldErrors: Record<string, string> = Object.create(null);
    const visibleAnswers = new Map<string, unknown>();
    const answerRows: Array<
        Pick<
            typeof surveyAnswers.$inferInsert,
            | 'contactValue'
            | 'numericValue'
            | 'questionId'
            | 'questionKey'
            | 'responseId'
            | 'skipped'
            | 'textValue'
            | 'type'
        >
    > = [];

    const responseId = randomUUID();
    for (const question of runtime.questions) {
        const answer =
            answersByKey.get(question.id) ?? answersByKey.get(question.key);
        const visible =
            surveyQuestionVisible(question.settings.showWhen, visibleAnswers) &&
            !(
                runtime.survey.key === DELIVERY_SATISFACTION_SURVEY_KEY &&
                question.type === 'contact_info' &&
                question.key === 'contact_info'
            );
        const result: ValidatedSurveyAnswer = visible
            ? validateAnswerForQuestion(question, answer)
            : { skipped: true };
        if ('numericValue' in result)
            visibleAnswers.set(question.key, result.numericValue);
        if ('textValue' in result)
            visibleAnswers.set(question.key, result.textValue);
        if ('error' in result) {
            fieldErrors[question.key] = result.error;
            continue;
        }
        answerRows.push({
            responseId,
            questionId: question.id,
            questionKey: question.key,
            type: question.type,
            skipped: 'skipped' in result ? result.skipped : false,
            numericValue: 'numericValue' in result ? result.numericValue : null,
            textValue: 'textValue' in result ? result.textValue : null,
            contactValue: 'contactValue' in result ? result.contactValue : null,
        });
    }

    if (Object.keys(fieldErrors).length > 0) {
        return {
            ok: false,
            status: 'invalid',
            message: 'Provjeri odgovore i pokušaj ponovno.',
            fieldErrors,
        };
    }

    if (
        runtime.survey.key === DELIVERY_SATISFACTION_SURVEY_KEY &&
        !visibleAnswers.size
    ) {
        return {
            ok: false,
            status: 'invalid',
            message: 'Odaberi barem jednu ocjenu ili napiši komentar.',
        };
    }
    const { assignment, survey, version } = runtime;
    async function saveResponse(tx: AccountDeletionFenceTransaction) {
        const [current] = await tx
            .select()
            .from(surveyAssignments)
            .where(eq(surveyAssignments.id, assignment.id))
            .for('update');
        const now = new Date();
        if (current?.status === 'submitted') return 'already_submitted';
        if (
            !current ||
            !['pending', 'started'].includes(current.status) ||
            assignmentIsExpired(current, now) ||
            !assignmentBelongsToCurrentUser({
                accountId,
                userId,
                assignment: current,
            })
        )
            return 'expired';
        await tx.insert(surveyResponses).values({
            id: responseId,
            assignmentId: assignment.id,
            surveyId: survey.id,
            versionId: version.id,
            accountId: assignment.accountId ?? accountId,
            userId,
            source: 'in_app',
            status: 'submitted',
            metadata: Object.fromEntries(
                Object.entries(metadata).filter(
                    ([key]) => key !== 'adminFollowUp',
                ),
            ),
            startedAt: current.startedAt ?? now,
            submittedAt: now,
            createdAt: now,
        });
        await tx.insert(surveyAnswers).values(
            answerRows.map((answer) => ({
                id: randomUUID(),
                ...answer,
                createdAt: now,
            })),
        );
        await tx
            .update(surveyAssignments)
            .set({
                status: 'submitted',
                startedAt: current.startedAt ?? now,
                context: current.startedAt
                    ? current.context
                    : { ...current.context, startTrigger: 'answer' },
                submittedAt: now,
                updatedAt: now,
            })
            .where(eq(surveyAssignments.id, assignment.id));
        return 'saved';
    }
    const status =
        survey.key === advent2026SurveyKey
            ? await withAccountDeletionFenceTransaction(
                  accountId,
                  async (tx) => {
                      if (
                          !(await hasPendingAdventPhysicalGift(
                              accountId,
                              tx,
                              advent2026CalendarId,
                          ))
                      ) {
                          return 'expired';
                      }
                      const existing = await tx.query.surveyResponses.findFirst(
                          {
                              columns: { id: true },
                              where: eq(
                                  surveyResponses.assignmentId,
                                  assignmentId,
                              ),
                          },
                      );
                      if (existing) return 'already_submitted';
                      return saveResponse(tx);
                  },
              )
            : await storage().transaction(saveResponse);
    if (status !== 'saved') {
        return {
            ok: false,
            status,
            message:
                status === 'expired'
                    ? 'Ova anketa više nije aktivna.'
                    : 'Anketa je već poslana.',
        };
    }

    return {
        ok: true,
        responseId,
    };
}

const defaultSurveyResponsePageSize = 25;
const maximumSurveyResponsePageSize = 100;
const maximumSurveyResponseExportCount = 50_000;
const maximumSurveyResponseExportBatchSize = 500;

function normalizePositiveInteger(value: number | undefined, fallback: number) {
    if (!Number.isFinite(value)) return fallback;
    return Math.max(1, Math.trunc(value ?? fallback));
}

function resolvedSurveyResponseAccountId() {
    return sql<
        string | null
    >`coalesce(${surveyResponses.accountId}, ${surveyAssignments.accountId})`;
}

function resolvedSurveyResponseUserId() {
    return sql<
        string | null
    >`coalesce(${surveyResponses.userId}, ${surveyAssignments.userId})`;
}

function escapeSurveyContextSearch(value: string) {
    return value
        .replaceAll('\\', '\\\\')
        .replaceAll('%', '\\%')
        .replaceAll('_', '\\_');
}

export async function setSurveyResponseFollowUp(
    surveyId: string,
    responseId: string,
    state: 'open' | 'done' | 'none',
) {
    const [row] = await storage()
        .update(surveyResponses)
        .set({
            metadata:
                state === 'none'
                    ? sql`${surveyResponses.metadata} - 'adminFollowUp'`
                    : sql`jsonb_set(${surveyResponses.metadata},'{adminFollowUp}',to_jsonb(${state}::text))`,
        })
        .where(
            and(
                eq(surveyResponses.surveyId, surveyId),
                eq(surveyResponses.id, responseId),
            ),
        )
        .returning({ id: surveyResponses.id });
    return Boolean(row);
}

function surveyResponseWhere({
    filters,
    surveyId,
    versionIds,
}: {
    filters: SurveyResponseFilters;
    surveyId: string;
    versionIds: string[];
}) {
    const accountId = filters.accountId?.trim() || null;
    const userId = filters.userId?.trim() || null;
    const monthKey = filters.monthKey?.trim() || null;
    const contextQuery = filters.contextQuery?.trim() || null;
    const contextPattern = contextQuery
        ? `%${escapeSurveyContextSearch(contextQuery)}%`
        : null;
    const contextEscapeCharacter = '\\';

    return and(
        eq(surveyResponses.surveyId, surveyId),
        inArray(surveyResponses.versionId, versionIds),
        filters.sendId
            ? eq(surveyAssignments.sendId, filters.sendId)
            : undefined,
        filters.followUp
            ? sql`coalesce(${surveyResponses.metadata}->>'adminFollowUp','none')=${filters.followUp}`
            : undefined,
        filters.hasComment
            ? sql`exists(select 1 from ${surveyAnswers} a inner join ${surveyQuestions} q on q.id=a.question_id
        where a.response_id=${surveyResponses.id} and not a.skipped and a.type='long_text'
         and q.settings->>'format' is null and trim(a.text_value)<>'' and q.key<>'fulfillment')`
            : undefined,
        filters.score !== undefined || filters.maxScore !== undefined
            ? sql`exists(select 1 from ${surveyAnswers} a where a.response_id=${surveyResponses.id}
        and not a.skipped and a.numeric_value is not null
        ${filters.questionId ? sql`and a.question_id=${filters.questionId}` : sql``}
        ${filters.score !== undefined ? sql`and a.numeric_value=${filters.score}` : sql``}
        ${filters.maxScore !== undefined ? sql`and a.numeric_value<=${filters.maxScore}` : sql``})`
            : undefined,
        filters.submittedFrom
            ? gte(surveyResponses.submittedAt, filters.submittedFrom)
            : undefined,
        filters.submittedTo
            ? lte(surveyResponses.submittedAt, filters.submittedTo)
            : undefined,
        accountId
            ? eq(resolvedSurveyResponseAccountId(), accountId)
            : undefined,
        userId ? eq(resolvedSurveyResponseUserId(), userId) : undefined,
        filters.source ? eq(surveyResponses.source, filters.source) : undefined,
        monthKey
            ? sql`${surveyAssignments.context}->>'monthKey' = ${monthKey}`
            : undefined,
        contextPattern
            ? or(
                  sql`${surveyAssignments.contextKey} ilike ${contextPattern} escape ${contextEscapeCharacter}`,
                  sql`${surveyAssignments.context}::text ilike ${contextPattern} escape ${contextEscapeCharacter}`,
                  sql`${surveyResponses.metadata}::text ilike ${contextPattern} escape ${contextEscapeCharacter}`,
              )
            : undefined,
    );
}

function sortSurveyQuestionsByVersion(
    questions: SelectSurveyQuestion[],
    versions: SelectSurveyVersion[],
) {
    const versionNumberById = new Map(
        versions.map((version) => [version.id, version.versionNumber]),
    );
    return [...questions].sort((left, right) => {
        const versionDifference =
            (versionNumberById.get(left.versionId) ?? 0) -
            (versionNumberById.get(right.versionId) ?? 0);
        if (versionDifference !== 0) return versionDifference;
        const orderDifference = left.sortOrder - right.sortOrder;
        return orderDifference !== 0
            ? orderDifference
            : left.id.localeCompare(right.id);
    });
}

type SurveyNumericAnswerRow = {
    questionId: string;
    numericValue: number | null;
    skipped: boolean;
    count: number;
};

function weightedMedian(
    rows: Array<{ count: number; value: number }>,
    totalCount: number,
) {
    if (totalCount === 0) return null;
    const sorted = [...rows].sort((left, right) => left.value - right.value);
    const valueAtRank = (rank: number) => {
        let seen = 0;
        for (const row of sorted) {
            seen += row.count;
            if (seen >= rank) return row.value;
        }
        return null;
    };
    const leftRank = Math.ceil(totalCount / 2);
    const rightRank = Math.floor(totalCount / 2) + 1;
    const left = valueAtRank(leftRank);
    const right = valueAtRank(rightRank);
    return left === null || right === null ? null : (left + right) / 2;
}

function buildNumericAggregatesFromRows(
    questions: SelectSurveyQuestion[],
    responseCountByVersion: ReadonlyMap<string, number>,
    answerRows: SurveyNumericAnswerRow[],
): SurveyNumericAggregate[] {
    const answersByQuestionId = new Map<string, SurveyNumericAnswerRow[]>();
    for (const answer of answerRows) {
        const existing = answersByQuestionId.get(answer.questionId) ?? [];
        existing.push(answer);
        answersByQuestionId.set(answer.questionId, existing);
    }

    return questions
        .filter((question) => question.type === 'opinion_scale')
        .map((question) => {
            const valueRows = (
                answersByQuestionId.get(question.id) ?? []
            ).flatMap((answer) =>
                !answer.skipped && answer.numericValue !== null
                    ? [
                          {
                              count: answer.count,
                              value: answer.numericValue,
                          },
                      ]
                    : [],
            );
            const distribution: Record<string, number> = {};
            let answeredCount = 0;
            let sum = 0;
            for (const row of valueRows) {
                answeredCount += row.count;
                sum += row.value * row.count;
                const key = row.value.toString();
                distribution[key] = (distribution[key] ?? 0) + row.count;
            }
            const versionResponseCount =
                responseCountByVersion.get(question.versionId) ?? 0;

            return {
                versionId: question.versionId,
                questionId: question.id,
                questionKey: question.key,
                title: question.title,
                count: answeredCount,
                unansweredCount: Math.max(
                    0,
                    versionResponseCount - answeredCount,
                ),
                average: answeredCount > 0 ? sum / answeredCount : null,
                median: weightedMedian(valueRows, answeredCount),
                distribution,
                scoreMetadata: question.scoreMetadata,
            };
        });
}

export async function getSurveyResponsePageAdmin({
    surveyId,
    page: requestedPage,
    pageSize: requestedPageSize,
    includeNumericAggregates = true,
    ...filters
}: SurveyResponsePageRequest): Promise<SurveyResponsePage | null> {
    const survey = await getSurveyById(surveyId);
    if (!survey) return null;

    const versions = await storage().query.surveyVersions.findMany({
        where: eq(surveyVersions.surveyId, surveyId),
        orderBy: desc(surveyVersions.versionNumber),
    });
    const requestedVersionId = filters.versionId?.trim() || null;
    const appliedVersionId =
        requestedVersionId &&
        versions.some((version) => version.id === requestedVersionId)
            ? requestedVersionId
            : null;
    const selectedVersionIds = appliedVersionId
        ? [appliedVersionId]
        : versions.map((version) => version.id);
    const pageSize = Math.min(
        maximumSurveyResponsePageSize,
        normalizePositiveInteger(
            requestedPageSize,
            defaultSurveyResponsePageSize,
        ),
    );
    if (selectedVersionIds.length === 0) {
        return {
            survey,
            versions,
            questions: [],
            responses: [],
            numericAggregates: [],
            totalCount: 0,
            page: 1,
            pageSize,
            pageCount: 0,
            appliedVersionId,
        };
    }

    const filtersWithAppliedVersion: SurveyResponseFilters = {
        ...filters,
        versionId: appliedVersionId,
    };
    const where = surveyResponseWhere({
        filters: filtersWithAppliedVersion,
        surveyId,
        versionIds: selectedVersionIds,
    });
    const [questionRows, countRows] = await Promise.all([
        storage().query.surveyQuestions.findMany({
            where: inArray(surveyQuestions.versionId, selectedVersionIds),
        }),
        storage()
            .select({
                versionId: surveyResponses.versionId,
                count: count(),
            })
            .from(surveyResponses)
            .leftJoin(
                surveyAssignments,
                and(
                    eq(surveyAssignments.id, surveyResponses.assignmentId),
                    eq(surveyAssignments.surveyId, surveyId),
                    eq(surveyAssignments.versionId, surveyResponses.versionId),
                ),
            )
            .where(where)
            .groupBy(surveyResponses.versionId),
    ]);
    const questions = sortSurveyQuestionsByVersion(questionRows, versions);
    const totalCount = countRows.reduce((total, row) => total + row.count, 0);
    const pageCount = Math.ceil(totalCount / pageSize);
    const normalizedPage = normalizePositiveInteger(requestedPage, 1);
    const page = pageCount > 0 ? Math.min(normalizedPage, pageCount) : 1;
    const resolvedAccountId = resolvedSurveyResponseAccountId();
    const resolvedUserId = resolvedSurveyResponseUserId();
    const numericQuestionIds = includeNumericAggregates
        ? questions
              .filter((question) => question.type === 'opinion_scale')
              .map((question) => question.id)
        : [];
    const [responseRows, numericAnswerRows] = await Promise.all([
        storage()
            .select({
                response: surveyResponses,
                assignment: surveyAssignments,
                version: surveyVersions,
                accountId: resolvedAccountId,
                userId: resolvedUserId,
                userName: users.userName,
                displayName: users.displayName,
            })
            .from(surveyResponses)
            .leftJoin(
                surveyAssignments,
                and(
                    eq(surveyAssignments.id, surveyResponses.assignmentId),
                    eq(surveyAssignments.surveyId, surveyId),
                    eq(surveyAssignments.versionId, surveyResponses.versionId),
                ),
            )
            .innerJoin(
                surveyVersions,
                and(
                    eq(surveyVersions.id, surveyResponses.versionId),
                    eq(surveyVersions.surveyId, surveyId),
                ),
            )
            .leftJoin(users, eq(users.id, resolvedUserId))
            .where(where)
            .orderBy(
                desc(surveyResponses.submittedAt),
                desc(surveyResponses.id),
            )
            .offset((page - 1) * pageSize)
            .limit(pageSize),
        numericQuestionIds.length > 0
            ? storage()
                  .select({
                      questionId: surveyAnswers.questionId,
                      numericValue: surveyAnswers.numericValue,
                      skipped: surveyAnswers.skipped,
                      count: count(),
                  })
                  .from(surveyResponses)
                  .leftJoin(
                      surveyAssignments,
                      and(
                          eq(
                              surveyAssignments.id,
                              surveyResponses.assignmentId,
                          ),
                          eq(surveyAssignments.surveyId, surveyId),
                          eq(
                              surveyAssignments.versionId,
                              surveyResponses.versionId,
                          ),
                      ),
                  )
                  .innerJoin(
                      surveyAnswers,
                      eq(surveyAnswers.responseId, surveyResponses.id),
                  )
                  .innerJoin(
                      surveyQuestions,
                      and(
                          eq(surveyQuestions.id, surveyAnswers.questionId),
                          eq(
                              surveyQuestions.versionId,
                              surveyResponses.versionId,
                          ),
                      ),
                  )
                  .where(
                      and(
                          where,
                          inArray(surveyAnswers.questionId, numericQuestionIds),
                      ),
                  )
                  .groupBy(
                      surveyAnswers.questionId,
                      surveyAnswers.numericValue,
                      surveyAnswers.skipped,
                  )
            : [],
    ]);
    const responseIds = responseRows.map((row) => row.response.id);
    const pageAnswerRows =
        responseIds.length > 0
            ? await storage()
                  .select({
                      answer: surveyAnswers,
                      question: surveyQuestions,
                  })
                  .from(surveyAnswers)
                  .innerJoin(
                      surveyResponses,
                      and(
                          eq(surveyResponses.id, surveyAnswers.responseId),
                          eq(surveyResponses.surveyId, surveyId),
                          inArray(surveyResponses.id, responseIds),
                      ),
                  )
                  .innerJoin(
                      surveyQuestions,
                      and(
                          eq(surveyQuestions.id, surveyAnswers.questionId),
                          eq(
                              surveyQuestions.versionId,
                              surveyResponses.versionId,
                          ),
                      ),
                  )
                  .orderBy(
                      asc(surveyQuestions.sortOrder),
                      asc(surveyAnswers.createdAt),
                      asc(surveyAnswers.id),
                  )
            : [];
    const answersByResponseId = new Map<string, SurveyResponseAnswerDetail[]>();
    for (const answer of pageAnswerRows) {
        const existing =
            answersByResponseId.get(answer.answer.responseId) ?? [];
        existing.push(answer);
        answersByResponseId.set(answer.answer.responseId, existing);
    }
    const responses = responseRows.map((row) => ({
        response: row.response,
        assignment: row.assignment,
        version: row.version,
        accountId: row.accountId,
        user:
            row.userId && row.userName
                ? {
                      id: row.userId,
                      userName: row.userName,
                      displayName: row.displayName,
                  }
                : null,
        answers: answersByResponseId.get(row.response.id) ?? [],
    }));

    return {
        survey,
        versions,
        questions,
        responses,
        numericAggregates: includeNumericAggregates
            ? buildNumericAggregatesFromRows(
                  questions,
                  new Map(countRows.map((row) => [row.versionId, row.count])),
                  numericAnswerRows,
              )
            : [],
        totalCount,
        page,
        pageSize,
        pageCount,
        appliedVersionId,
    };
}

export async function prepareSurveyResponseExportAdmin({
    surveyId,
    maximumResponseCount: requestedMaximumResponseCount,
    ...filters
}: SurveyResponseExportRequest): Promise<SurveyResponseExportPreparation | null> {
    const survey = await getSurveyById(surveyId);
    if (!survey) return null;

    const versions = await storage().query.surveyVersions.findMany({
        where: eq(surveyVersions.surveyId, surveyId),
        orderBy: desc(surveyVersions.versionNumber),
    });
    const requestedVersionId = filters.versionId?.trim() || null;
    const appliedVersionId =
        requestedVersionId &&
        versions.some((version) => version.id === requestedVersionId)
            ? requestedVersionId
            : null;
    const selectedVersionIds = appliedVersionId
        ? [appliedVersionId]
        : versions.map((version) => version.id);
    if (selectedVersionIds.length === 0) {
        return {
            status: 'ready',
            survey,
            versions,
            questions: [],
            responseIds: [],
            appliedVersionId,
        };
    }

    const maximumResponseCount = Math.min(
        maximumSurveyResponseExportCount,
        normalizePositiveInteger(
            requestedMaximumResponseCount,
            maximumSurveyResponseExportCount,
        ),
    );
    const where = surveyResponseWhere({
        surveyId,
        versionIds: selectedVersionIds,
        filters: {
            ...filters,
            versionId: appliedVersionId,
        },
    });
    const [questionRows, responseIdRows] = await Promise.all([
        storage().query.surveyQuestions.findMany({
            where: inArray(surveyQuestions.versionId, selectedVersionIds),
        }),
        storage()
            .select({ id: surveyResponses.id })
            .from(surveyResponses)
            .leftJoin(
                surveyAssignments,
                and(
                    eq(surveyAssignments.id, surveyResponses.assignmentId),
                    eq(surveyAssignments.surveyId, surveyId),
                    eq(surveyAssignments.versionId, surveyResponses.versionId),
                ),
            )
            .where(where)
            .orderBy(
                desc(surveyResponses.submittedAt),
                desc(surveyResponses.id),
            )
            .limit(maximumResponseCount + 1),
    ]);
    if (responseIdRows.length > maximumResponseCount) {
        return {
            status: 'too_large',
            reason: 'responses',
        };
    }

    return {
        status: 'ready',
        survey,
        versions,
        questions: sortSurveyQuestionsByVersion(questionRows, versions),
        responseIds: responseIdRows.map((row) => row.id),
        appliedVersionId,
    };
}

export async function getSurveyResponseExportBatchAdmin({
    responseIds,
    surveyId,
}: {
    responseIds: string[];
    surveyId: string;
}): Promise<SurveyResponseExportRow[]> {
    const orderedResponseIds = uniqueStrings(responseIds).slice(
        0,
        maximumSurveyResponseExportBatchSize,
    );
    if (orderedResponseIds.length === 0) return [];

    const resolvedAccountId = resolvedSurveyResponseAccountId();
    const resolvedUserId = resolvedSurveyResponseUserId();
    const responseRows = await storage()
        .select({
            response: surveyResponses,
            assignment: surveyAssignments,
            version: surveyVersions,
            accountId: resolvedAccountId,
            userId: resolvedUserId,
            userName: users.userName,
            displayName: users.displayName,
        })
        .from(surveyResponses)
        .leftJoin(
            surveyAssignments,
            and(
                eq(surveyAssignments.id, surveyResponses.assignmentId),
                eq(surveyAssignments.surveyId, surveyId),
                eq(surveyAssignments.versionId, surveyResponses.versionId),
            ),
        )
        .innerJoin(
            surveyVersions,
            and(
                eq(surveyVersions.id, surveyResponses.versionId),
                eq(surveyVersions.surveyId, surveyId),
            ),
        )
        .leftJoin(users, eq(users.id, resolvedUserId))
        .where(
            and(
                eq(surveyResponses.surveyId, surveyId),
                inArray(surveyResponses.id, orderedResponseIds),
            ),
        );
    const returnedResponseIds = responseRows.map((row) => row.response.id);
    const answerRows =
        returnedResponseIds.length > 0
            ? await storage()
                  .select({
                      answer: surveyAnswers,
                      question: surveyQuestions,
                  })
                  .from(surveyAnswers)
                  .innerJoin(
                      surveyResponses,
                      and(
                          eq(surveyResponses.id, surveyAnswers.responseId),
                          eq(surveyResponses.surveyId, surveyId),
                          inArray(surveyResponses.id, returnedResponseIds),
                      ),
                  )
                  .innerJoin(
                      surveyQuestions,
                      and(
                          eq(surveyQuestions.id, surveyAnswers.questionId),
                          eq(
                              surveyQuestions.versionId,
                              surveyResponses.versionId,
                          ),
                      ),
                  )
                  .orderBy(
                      asc(surveyQuestions.sortOrder),
                      asc(surveyAnswers.createdAt),
                      asc(surveyAnswers.id),
                  )
            : [];
    const answersByResponseId = new Map<string, SurveyResponseAnswerDetail[]>();
    for (const answer of answerRows) {
        const existing =
            answersByResponseId.get(answer.answer.responseId) ?? [];
        existing.push(answer);
        answersByResponseId.set(answer.answer.responseId, existing);
    }
    const rowByResponseId = new Map(
        responseRows.map((row) => [
            row.response.id,
            {
                response: row.response,
                assignment: row.assignment,
                version: row.version,
                accountId: row.accountId,
                user:
                    row.userId && row.userName
                        ? {
                              id: row.userId,
                              userName: row.userName,
                              displayName: row.displayName,
                          }
                        : null,
                answers: answersByResponseId.get(row.response.id) ?? [],
            },
        ]),
    );

    return orderedResponseIds.flatMap((responseId) => {
        const row = rowByResponseId.get(responseId);
        return row ? [row] : [];
    });
}

export async function getSurveyResultsAdmin({
    from,
    monthKey,
    surveyId,
    to,
    versionId,
}: {
    from?: Date | null;
    monthKey?: string | null;
    surveyId: string;
    to?: Date | null;
    versionId?: string | null;
}): Promise<SurveyResults | null> {
    const survey = await getSurveyById(surveyId);
    if (!survey) return null;

    const versions = await storage().query.surveyVersions.findMany({
        where: eq(surveyVersions.surveyId, surveyId),
        orderBy: desc(surveyVersions.versionNumber),
    });
    const requestedVersionId = versionId?.trim() || null;
    const selectedVersionIds =
        requestedVersionId &&
        versions.some((version) => version.id === requestedVersionId)
            ? [requestedVersionId]
            : versions.map((version) => version.id);
    if (selectedVersionIds.length === 0) {
        return {
            survey,
            versions,
            questions: [],
            responses: [],
            numericAggregates: [],
        };
    }

    const where = surveyResponseWhere({
        surveyId,
        versionIds: selectedVersionIds,
        filters: {
            submittedFrom: from,
            submittedTo: to,
            monthKey,
        },
    });
    const [questionRows, responseRows] = await Promise.all([
        storage().query.surveyQuestions.findMany({
            where: inArray(surveyQuestions.versionId, selectedVersionIds),
        }),
        storage()
            .select({
                response: surveyResponses,
                assignment: surveyAssignments,
            })
            .from(surveyResponses)
            .leftJoin(
                surveyAssignments,
                and(
                    eq(surveyAssignments.id, surveyResponses.assignmentId),
                    eq(surveyAssignments.surveyId, surveyId),
                    eq(surveyAssignments.versionId, surveyResponses.versionId),
                ),
            )
            .where(where)
            .orderBy(
                desc(surveyResponses.submittedAt),
                desc(surveyResponses.id),
            ),
    ]);
    const questions = sortSurveyQuestionsByVersion(questionRows, versions);
    const responseIds = responseRows.map((row) => row.response.id);
    const answerRows =
        responseIds.length > 0
            ? await storage().query.surveyAnswers.findMany({
                  where: inArray(surveyAnswers.responseId, responseIds),
                  orderBy: [
                      asc(surveyAnswers.createdAt),
                      asc(surveyAnswers.id),
                  ],
              })
            : [];
    const answersByResponseId = new Map<string, SelectSurveyAnswer[]>();
    for (const answer of answerRows) {
        const existing = answersByResponseId.get(answer.responseId) ?? [];
        existing.push(answer);
        answersByResponseId.set(answer.responseId, existing);
    }
    const responses = responseRows.map((row) => ({
        response: row.response,
        assignment: row.assignment,
        answers: answersByResponseId.get(row.response.id) ?? [],
    }));

    return {
        survey,
        versions,
        questions,
        responses,
        numericAggregates: buildNumericAggregates(questions, responses),
    };
}

export async function getSurveyResponseAdmin({
    responseId,
    surveyId,
}: {
    responseId: string;
    surveyId: string;
}): Promise<SurveyResponseDetail | null> {
    const resolvedAccountId = resolvedSurveyResponseAccountId();
    const resolvedUserId = resolvedSurveyResponseUserId();
    const row = (
        await storage()
            .select({
                response: surveyResponses,
                assignment: surveyAssignments,
                version: surveyVersions,
                accountId: resolvedAccountId,
                userId: resolvedUserId,
                userName: users.userName,
                displayName: users.displayName,
            })
            .from(surveyResponses)
            .leftJoin(
                surveyAssignments,
                and(
                    eq(surveyAssignments.id, surveyResponses.assignmentId),
                    eq(surveyAssignments.surveyId, surveyId),
                    eq(surveyAssignments.versionId, surveyResponses.versionId),
                ),
            )
            .innerJoin(
                surveyVersions,
                and(
                    eq(surveyVersions.id, surveyResponses.versionId),
                    eq(surveyVersions.surveyId, surveyId),
                ),
            )
            .leftJoin(users, eq(users.id, resolvedUserId))
            .where(
                and(
                    eq(surveyResponses.id, responseId),
                    eq(surveyResponses.surveyId, surveyId),
                ),
            )
            .limit(1)
    )[0];
    if (!row) return null;

    const answers = await storage()
        .select({
            answer: surveyAnswers,
            question: surveyQuestions,
        })
        .from(surveyAnswers)
        .innerJoin(
            surveyQuestions,
            and(
                eq(surveyQuestions.id, surveyAnswers.questionId),
                eq(surveyQuestions.versionId, row.response.versionId),
            ),
        )
        .where(eq(surveyAnswers.responseId, row.response.id))
        .orderBy(
            asc(surveyQuestions.sortOrder),
            asc(surveyAnswers.createdAt),
            asc(surveyAnswers.id),
        );

    return {
        response: row.response,
        assignment: row.assignment,
        version: row.version,
        accountId: row.accountId,
        user:
            row.userId && row.userName
                ? {
                      id: row.userId,
                      userName: row.userName,
                      displayName: row.displayName,
                  }
                : null,
        answers,
    };
}

export function buildNumericAggregates<
    T extends {
        response: SelectSurveyResponse;
        answers: Array<SurveyResponseAnswerDetail | SelectSurveyAnswer>;
    },
>(questions: SelectSurveyQuestion[], responses: T[]): SurveyNumericAggregate[] {
    const responseCountByVersion = new Map<string, number>();
    for (const response of responses) {
        responseCountByVersion.set(
            response.response.versionId,
            (responseCountByVersion.get(response.response.versionId) ?? 0) + 1,
        );
    }

    return buildNumericAggregatesFromRows(
        questions,
        responseCountByVersion,
        responses.flatMap((response) =>
            response.answers.map((item) => {
                const answer = 'answer' in item ? item.answer : item;
                return {
                    questionId: answer.questionId,
                    numericValue: answer.numericValue,
                    skipped: answer.skipped,
                    count: 1,
                };
            }),
        ),
    );
}

export async function getSurveyWorkspaceAdminDetails(
    surveyId: string,
    sendPage = 1,
) {
    const survey = await getSurveyById(surveyId);
    if (!survey) return null;
    const [versions, sends, assignments, [total]] = await Promise.all([
        storage().query.surveyVersions.findMany({
            where: eq(surveyVersions.surveyId, surveyId),
            orderBy: desc(surveyVersions.versionNumber),
        }),
        storage().query.surveySends.findMany({
            where: eq(surveySends.surveyId, surveyId),
            orderBy: [desc(surveySends.createdAt), desc(surveySends.id)],
            limit: 50,
            offset: (sendPage - 1) * 50,
        }),
        storage().query.surveyAssignments.findMany({
            where: eq(surveyAssignments.surveyId, surveyId),
            orderBy: desc(surveyAssignments.createdAt),
            limit: 50,
        }),
        storage()
            .select({ value: count() })
            .from(surveySends)
            .where(eq(surveySends.surveyId, surveyId)),
    ]);
    const deliveryCounts = await surveyDeliveryCounts(
        sends.map((send) => send.id),
    );
    const questionGroups = await Promise.all(
        versions.map(async (version) => ({
            version,
            questions: await getSurveyQuestions(version.id),
        })),
    );
    return {
        survey,
        versions,
        questionGroups,
        sendCount: total.value,
        sendPage,
        deliveryCounts,
        sends,
        assignments,
    };
}

export async function getSurveyAdminDetails(surveyId: string) {
    const [details, results] = await Promise.all([
        getSurveyWorkspaceAdminDetails(surveyId),
        getSurveyResultsAdmin({ surveyId }),
    ]);
    if (!details) return null;

    return {
        ...details,
        results,
    };
}

export const deliverySatisfactionSurveyTemplate = {
    key: DELIVERY_SATISFACTION_SURVEY_KEY,
    title: 'Zadovoljstvo dostavom',
    description:
        'Kratka anketa o kvaliteti povrća, dostavi i komunikaciji Gredice tima.',
    category: 'delivery',
    introTitle: 'Kako su prošle dostave?',
    introDescription:
        'Tvoj odgovor vidi tim Gredica i povezan je s tvojim računom.',
    thankYouTitle: 'Hvala ti na odgovoru!',
    thankYouDescription:
        'Tvoj odgovor pomaže da sljedeća dostava bude još bolja.',
    metadata: {
        source: 'typeform_replacement',
        typeformId: DELIVERY_SATISFACTION_TYPEFORM_ID,
        typeformUrl: DELIVERY_SATISFACTION_TYPEFORM_URL,
    },
    questions: [
        {
            key: 'vegetable_quality',
            title: 'Kako ti se čini kvaliteta povrća?',
            type: 'opinion_scale',
            required: false,
            settings: {
                type: 'opinion_scale',
                min: 0,
                max: 10,
                step: 1,
            },
            scoreMetadata: {
                internalScore: true,
                publicScore: false,
            },
        },
        {
            key: 'delivery_speed_quality',
            title: 'Kako ocjenjuješ brzinu dostave?',
            type: 'opinion_scale',
            required: false,
            settings: {
                type: 'opinion_scale',
                min: 0,
                max: 10,
                step: 1,
            },
            scoreMetadata: {
                internalScore: true,
                publicScore: false,
            },
        },
        {
            key: 'team_communication',
            title: 'Kako ti se čini komunikacija s našim timom?',
            type: 'opinion_scale',
            required: false,
            settings: {
                type: 'opinion_scale',
                min: 0,
                max: 10,
                step: 1,
            },
            scoreMetadata: {
                internalScore: true,
                publicScore: false,
            },
        },
        {
            key: 'improvement_text',
            title: 'Što možemo bolje?',
            type: 'long_text',
            required: false,
            settings: {
                type: 'long_text',
                maxLength: 2000,
            },
        },
    ],
} satisfies SurveyDefinitionInput;

export async function seedDeliverySatisfactionSurveyDefinition({
    createdByUserId,
    publish = false,
}: {
    createdByUserId?: string | null;
    publish?: boolean;
} = {}) {
    const existing = await getSurveyByKey(DELIVERY_SATISFACTION_SURVEY_KEY);
    if (existing) return existing;

    const { surveyId, versionId } = await createSurveyDefinition({
        ...deliverySatisfactionSurveyTemplate,
        createdByUserId,
    });

    if (publish) {
        await publishSurveyVersion({ surveyId, versionId });
    }

    const survey = await getSurveyById(surveyId);
    if (!survey) {
        throw new Error('Delivery satisfaction survey was not created');
    }
    return survey;
}

export async function ensureDeliverySatisfactionSurveyPublished() {
    const seeded = await seedDeliverySatisfactionSurveyDefinition({
        publish: true,
    });
    if (seeded.status !== 'published' || seeded.metadata.paused === true)
        return null;
    if (seeded.activeVersionId) {
        const version = await getSurveyVersion(seeded.activeVersionId);
        if (version?.status === 'published') {
            return { survey: seeded, version };
        }
    }

    return null;
}

export async function findDeliverySatisfactionAssignment({
    accountId,
    monthKey,
}: {
    accountId: string;
    monthKey: string;
}) {
    const published = await getPublishedSurveyVersionByKey(
        DELIVERY_SATISFACTION_SURVEY_KEY,
    );
    if (!published) return null;
    return await storage().query.surveyAssignments.findFirst({
        where: and(
            eq(surveyAssignments.surveyId, published.survey.id),
            eq(surveyAssignments.targetKey, targetKey({ accountId })),
            eq(
                surveyAssignments.contextKey,
                `delivery:${accountId}:${monthKey}`,
            ),
        ),
    });
}

export type SurveyUserRecord = Pick<
    typeof users.$inferSelect,
    'displayName' | 'id' | 'userName'
>;
