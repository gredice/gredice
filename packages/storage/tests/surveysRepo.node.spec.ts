import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    archiveSurvey,
    buildNumericAggregates,
    claimSurveyDelivery,
    closeSurveyAssignments,
    createSurveyAssignments,
    createSurveyDefinition,
    createSurveyDraftVersion,
    createSurveySend,
    DELIVERY_SATISFACTION_SURVEY_KEY,
    duplicateSurveyDefinition,
    ensureDeliverySatisfactionSurveyPublished,
    finishSurveyDelivery,
    getPublishedSurveyVersionByKey,
    getSurveyAnalyticsAdmin,
    getSurveyAssignmentRuntime,
    getSurveyById,
    getSurveyDispatchWork,
    getSurveyQuestions,
    getSurveyResponseAdmin,
    getSurveyResponseExportBatchAdmin,
    getSurveyResponsePageAdmin,
    getSurveyResultsAdmin,
    getSurveyVersion,
    getSurveyWorkspaceAdminDetails,
    listAssignedSurveysForUser,
    listSurveysAdmin,
    prepareSurveyResponseExportAdmin,
    previewSurveyAudience,
    publishSurveyVersion,
    seedDeliverySatisfactionSurveyDefinition,
    setSurveyPaused,
    setSurveyResponseFollowUp,
    startSurveyAssignment,
    storage,
    submitSurveyResponse,
    surveyAssignments,
    surveyDeliveryCounts,
    surveyDestinations,
    surveyResponses,
    surveySendDeliveries,
    surveySends,
    surveyVersions,
    updateSurveyDraftVersion,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestDb } from './testDb';

async function createTestUser() {
    const userId = randomUUID();
    const accountId = randomUUID();
    const email = `survey-${userId}@example.com`;
    await storage().insert(accounts).values({ id: accountId });
    await storage().insert(users).values({
        id: userId,
        userName: email,
        displayName: 'Survey Test User',
        role: 'user',
    });
    await storage().insert(accountUsers).values({ accountId, userId });
    return { accountId, userId };
}

async function createPublishedSurvey() {
    const { surveyId, versionId } = await createSurveyDefinition({
        key: `survey_${randomUUID()}`,
        title: 'Test survey',
        description: 'Repository test survey',
        category: 'test',
        introTitle: 'Test intro',
        introDescription: 'Test intro description',
        thankYouTitle: 'Thanks',
        thankYouDescription: 'Done',
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                required: true,
                settings: {
                    type: 'opinion_scale',
                    min: 0,
                    max: 10,
                    step: 2,
                },
                scoreMetadata: { internalScore: true },
            },
            {
                key: 'comment',
                title: 'Comment',
                type: 'long_text',
                required: false,
                settings: { type: 'long_text', maxLength: 200 },
            },
            {
                key: 'contact',
                title: 'Contact',
                type: 'contact_info',
                required: false,
                settings: {
                    type: 'contact_info',
                    fields: ['first_name', 'last_name', 'phone', 'email'],
                    phoneDefaultCountry: 'HR',
                },
            },
        ],
    });
    await publishSurveyVersion({ surveyId, versionId });
    return { surveyId, versionId };
}

test('delivery satisfaction seed is idempotent and skips redundant contact questions', async () => {
    createTestDb();

    const first = await seedDeliverySatisfactionSurveyDefinition({
        publish: true,
    });
    const second = await seedDeliverySatisfactionSurveyDefinition({
        publish: true,
    });

    assert.equal(first.id, second.id);
    assert.equal(second.key, DELIVERY_SATISFACTION_SURVEY_KEY);
    assert.equal(second.status, 'published');
    assert.ok(second.activeVersionId);

    const published = await getPublishedSurveyVersionByKey(
        DELIVERY_SATISFACTION_SURVEY_KEY,
    );
    assert.ok(published);

    assert.deepEqual(
        published.questions.map((question) => ({
            key: question.key,
            required: question.required,
            sortOrder: question.sortOrder,
            type: question.type,
        })),
        [
            {
                key: 'vegetable_quality',
                required: false,
                sortOrder: 1,
                type: 'opinion_scale',
            },
            {
                key: 'delivery_speed_quality',
                required: false,
                sortOrder: 2,
                type: 'opinion_scale',
            },
            {
                key: 'team_communication',
                required: false,
                sortOrder: 3,
                type: 'opinion_scale',
            },
            {
                key: 'improvement_text',
                required: false,
                sortOrder: 4,
                type: 'long_text',
            },
        ],
    );

    const scaleSettings = published.questions
        .filter((question) => question.type === 'opinion_scale')
        .map((question) => question.settings);
    assert.equal(scaleSettings.length, 3);
    assert.ok(
        scaleSettings.every(
            (settings) =>
                settings.type === 'opinion_scale' &&
                settings.min === 0 &&
                settings.max === 10,
        ),
    );
});

test('survey audiences resolve account and user targets without duplicates', async () => {
    createTestDb();

    const first = await createTestUser();
    const second = await createTestUser();
    await storage().insert(accountUsers).values({
        accountId: first.accountId,
        userId: second.userId,
    });

    const accountPreview = await previewSurveyAudience({
        type: 'accounts',
        accountIds: [first.accountId, first.accountId],
    });
    assert.equal(accountPreview.accountCount, 1);
    assert.equal(accountPreview.userCount, 2);
    assert.equal(accountPreview.targetCount, 2);

    const explicitPreview = await previewSurveyAudience({
        type: 'explicit',
        recipients: [
            { accountId: first.accountId, userId: first.userId },
            { accountId: first.accountId, userId: first.userId },
            { accountId: first.accountId, userId: 'missing-user' },
            { accountId: second.accountId },
        ],
    });
    assert.equal(explicitPreview.explicitRecipientCount, 3);
    assert.equal(explicitPreview.unmatchedRecipientCount, 1);
    assert.deepEqual(
        explicitPreview.recipients
            .map((recipient) => ({
                accountId: recipient.accountId,
                userId: recipient.userId ?? null,
            }))
            .sort((left, right) =>
                `${left.accountId}:${left.userId ?? ''}`.localeCompare(
                    `${right.accountId}:${right.userId ?? ''}`,
                ),
            ),
        [
            { accountId: first.accountId, userId: first.userId },
            { accountId: second.accountId, userId: null },
        ].sort((left, right) =>
            `${left.accountId}:${left.userId ?? ''}`.localeCompare(
                `${right.accountId}:${right.userId ?? ''}`,
            ),
        ),
    );
});

test('survey assignments are duplicate-safe by version target and context key', async () => {
    createTestDb();

    const { surveyId, versionId } = await createPublishedSurvey();
    const { accountId, userId } = await createTestUser();

    const first = await createSurveyAssignments({
        versionId,
        contextKey: `context-${randomUUID()}`,
        context: { sourceWorkflow: 'test' },
        recipients: [{ accountId, userId }],
    });
    const second = await createSurveyAssignments({
        versionId,
        contextKey: first.assignments[0]?.assignment.contextKey ?? '',
        context: { sourceWorkflow: 'test' },
        recipients: [{ accountId, userId }],
    });

    assert.equal(first.createdCount, 1);
    assert.equal(first.skippedDuplicateCount, 0);
    assert.equal(second.createdCount, 0);
    assert.equal(second.skippedDuplicateCount, 1);
    assert.equal(
        first.assignments[0]?.assignment.id,
        second.assignments[0]?.assignment.id,
    );

    const send = await createSurveySend({
        versionId,
        name: 'Manual send',
        audience: {
            type: 'explicit',
            recipients: [{ accountId }],
        },
        channelPolicy: { inApp: true, email: false },
        contextKey: `manual-${randomUUID()}`,
        createdByUserId: userId,
        createdFromAccountId: accountId,
    });

    assert.equal(send.send.surveyId, surveyId);
    assert.equal(send.createdCount, 1);
    assert.equal(send.preview.targetCount, 1);

    const newest = (
        await listAssignedSurveysForUser({
            accountId,
            userId,
            page: { limit: 1 },
        })
    )[0];
    assert.ok(newest);
    assert.equal(newest.sendId, send.send.id);
    assert.equal(newest.title, 'Test survey');
    assert.equal(newest.purpose, 'Repository test survey');
    const older = await listAssignedSurveysForUser({
        accountId,
        userId,
        page: { limit: 1, after: { id: newest.id, sortAt: newest.sortAt } },
    });
    assert.deepEqual(
        older.map((assignment) => assignment.id),
        [first.assignments[0]?.assignment.id],
    );

    const adminHead = (await listSurveysAdmin({ limit: 1 }))[0];
    assert.ok(adminHead);
    assert.equal(adminHead.survey.id, surveyId);
    assert.equal(adminHead.assignmentCount, 2);
});

test('draft survey versions update in place without losing supported question settings', async () => {
    createTestDb();

    const created = await createSurveyDefinition({
        key: `editable_${randomUUID()}`,
        title: 'Editable survey',
        metadata: { owner: 'surveys' },
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                required: true,
                settings: {
                    type: 'opinion_scale',
                    min: 1,
                    max: 9,
                    step: 2,
                    minLabel: 'Low',
                    maxLabel: 'High',
                },
                scoreMetadata: {
                    internalScore: true,
                    publicScore: true,
                    npsLike: true,
                },
            },
            {
                key: 'comment',
                title: 'Comment',
                type: 'long_text',
                settings: {
                    type: 'long_text',
                    maxLength: 640,
                    placeholder: 'Tell us more',
                },
            },
            {
                key: 'contact',
                title: 'Contact',
                type: 'contact_info',
                settings: {
                    type: 'contact_info',
                    fields: ['first_name', 'phone'],
                    phoneDefaultCountry: 'SI',
                },
            },
        ],
    });

    const updated = await updateSurveyDraftVersion({
        surveyId: created.surveyId,
        versionId: created.versionId,
        definition: {
            title: 'Edited survey',
            description: 'Edited description',
            introTitle: 'Welcome',
            introDescription: 'Please answer.',
            thankYouTitle: 'Thank you',
            thankYouDescription: 'Finished.',
            metadata: { owner: 'surveys' },
            questions: [
                {
                    key: 'contact',
                    title: 'Contact',
                    type: 'contact_info',
                    settings: {
                        type: 'contact_info',
                        fields: ['first_name', 'phone'],
                        phoneDefaultCountry: 'SI',
                    },
                },
                {
                    key: 'score',
                    title: 'Score',
                    type: 'opinion_scale',
                    required: true,
                    settings: {
                        type: 'opinion_scale',
                        min: 1,
                        max: 9,
                        step: 2,
                        minLabel: 'Low',
                        maxLabel: 'High',
                    },
                    scoreMetadata: {
                        internalScore: true,
                        publicScore: true,
                        npsLike: true,
                    },
                },
                {
                    key: 'comment',
                    title: 'Comment',
                    type: 'long_text',
                    settings: {
                        type: 'long_text',
                        maxLength: 640,
                        placeholder: 'Tell us more',
                    },
                },
            ],
        },
    });

    assert.deepEqual(updated, {
        surveyId: created.surveyId,
        versionId: created.versionId,
        versionNumber: 1,
    });
    assert.equal(
        (await getSurveyById(created.surveyId))?.title,
        'Edited survey',
    );
    assert.deepEqual(
        (await getSurveyQuestions(created.versionId)).map((question) => ({
            key: question.key,
            required: question.required,
            scoreMetadata: question.scoreMetadata,
            settings: question.settings,
            sortOrder: question.sortOrder,
        })),
        [
            {
                key: 'contact',
                required: false,
                scoreMetadata: {},
                settings: {
                    type: 'contact_info',
                    fields: ['first_name', 'phone'],
                    phoneDefaultCountry: 'SI',
                },
                sortOrder: 1,
            },
            {
                key: 'score',
                required: true,
                scoreMetadata: {
                    internalScore: true,
                    publicScore: true,
                    npsLike: true,
                },
                settings: {
                    type: 'opinion_scale',
                    min: 1,
                    max: 9,
                    step: 2,
                    minLabel: 'Low',
                    maxLabel: 'High',
                },
                sortOrder: 2,
            },
            {
                key: 'comment',
                required: false,
                scoreMetadata: {},
                settings: {
                    type: 'long_text',
                    maxLength: 640,
                    placeholder: 'Tell us more',
                },
                sortOrder: 3,
            },
        ],
    );

    await publishSurveyVersion(created);
    await assert.rejects(
        publishSurveyVersion(created),
        /Only draft survey versions can be published/u,
    );
    await assert.rejects(
        updateSurveyDraftVersion({
            surveyId: created.surveyId,
            versionId: created.versionId,
            definition: {
                title: 'Forbidden edit',
                questions: [
                    {
                        key: 'score',
                        title: 'Score',
                        type: 'opinion_scale',
                        settings: {
                            type: 'opinion_scale',
                            min: 0,
                            max: 10,
                        },
                    },
                ],
            },
        }),
        /Only draft survey versions can be edited/u,
    );
    assert.equal(
        (await getSurveyVersion(created.versionId))?.title,
        'Edited survey',
    );

    await archiveSurvey(created.surveyId);
    await assert.rejects(
        updateSurveyDraftVersion({
            surveyId: created.surveyId,
            versionId: created.versionId,
            definition: {
                title: 'Forbidden archived edit',
                questions: [
                    {
                        key: 'score',
                        title: 'Score',
                        type: 'opinion_scale',
                        settings: {
                            type: 'opinion_scale',
                            min: 0,
                            max: 10,
                        },
                    },
                ],
            },
        }),
        /Only draft survey versions can be edited/u,
    );
});

test('concurrent survey publishes leave exactly one published version', async () => {
    createTestDb();

    const first = await createSurveyDefinition({
        key: `concurrent_publish_${randomUUID()}`,
        title: 'Concurrent publish',
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                settings: {
                    type: 'opinion_scale',
                    min: 0,
                    max: 10,
                },
            },
        ],
    });
    const second = await createSurveyDraftVersion(first.surveyId, {
        title: 'Concurrent publish v2',
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                settings: {
                    type: 'opinion_scale',
                    min: 0,
                    max: 10,
                },
            },
        ],
    });

    await Promise.all([
        publishSurveyVersion(first),
        publishSurveyVersion({
            surveyId: first.surveyId,
            versionId: second.versionId,
        }),
    ]);

    const [survey, versions] = await Promise.all([
        getSurveyById(first.surveyId),
        storage()
            .select()
            .from(surveyVersions)
            .where(eq(surveyVersions.surveyId, first.surveyId)),
    ]);
    const published = versions.filter(
        (version) => version.status === 'published',
    );

    assert.equal(published.length, 1);
    assert.equal(
        versions.filter((version) => version.status === 'archived').length,
        1,
    );
    assert.equal(survey?.activeVersionId, published[0]?.id);
});

test('concurrent survey draft creation assigns unique version numbers', async () => {
    createTestDb();

    const first = await createSurveyDefinition({
        key: `concurrent_version_${randomUUID()}`,
        title: 'Concurrent version',
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                settings: {
                    type: 'opinion_scale',
                    min: 0,
                    max: 10,
                },
            },
        ],
    });
    const definition = {
        title: 'Concurrent draft',
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale' as const,
                settings: {
                    type: 'opinion_scale' as const,
                    min: 0,
                    max: 10,
                },
            },
        ],
    };

    const versions = await Promise.all([
        createSurveyDraftVersion(first.surveyId, definition),
        createSurveyDraftVersion(first.surveyId, definition),
    ]);

    assert.deepEqual(
        versions
            .map((version) => version.versionNumber)
            .sort((left, right) => left - right),
        [2, 3],
    );
});

test('draft editing refuses versions with operational history', async () => {
    createTestDb();

    const created = await createSurveyDefinition({
        key: `operational_${randomUUID()}`,
        title: 'Draft with operational history',
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                settings: {
                    type: 'opinion_scale',
                    min: 0,
                    max: 10,
                },
            },
        ],
    });
    await storage()
        .insert(surveySends)
        .values({
            id: randomUUID(),
            surveyId: created.surveyId,
            versionId: created.versionId,
            name: 'Unexpected draft send',
            audience: { type: 'accounts', accountIds: [] },
            channelPolicy: { inApp: true, email: false },
            contextKey: `unexpected-${randomUUID()}`,
        });

    await assert.rejects(
        updateSurveyDraftVersion({
            surveyId: created.surveyId,
            versionId: created.versionId,
            definition: {
                title: 'Blocked update',
                questions: [
                    {
                        key: 'score',
                        title: 'Score',
                        type: 'opinion_scale',
                        settings: {
                            type: 'opinion_scale',
                            min: 0,
                            max: 10,
                        },
                    },
                ],
            },
        }),
        /Survey versions with operational history cannot be edited/u,
    );
});

test('survey duplication copies only definition content into fresh draft identities', async () => {
    createTestDb();

    const sourceCreator = await createTestUser();
    const destinationCreator = await createTestUser();
    const source = await createSurveyDefinition({
        key: `source_${randomUUID()}`,
        title: 'Source survey',
        description: 'Source description',
        category: 'delivery',
        introTitle: 'Source intro',
        introDescription: 'Source intro description',
        thankYouTitle: 'Source thanks',
        thankYouDescription: 'Source done',
        metadata: { copied: 'definition-only' },
        createdByUserId: sourceCreator.userId,
        questions: [
            {
                key: 'score',
                title: 'Score',
                type: 'opinion_scale',
                settings: {
                    type: 'opinion_scale',
                    min: 0,
                    max: 10,
                    step: 1,
                },
            },
        ],
    });
    await publishSurveyVersion(source);
    const sourceSend = await createSurveySend({
        versionId: source.versionId,
        name: 'Source send',
        audience: {
            type: 'explicit',
            recipients: [
                {
                    accountId: sourceCreator.accountId,
                    userId: sourceCreator.userId,
                },
            ],
        },
        channelPolicy: { inApp: true, email: false },
        contextKey: `duplicate-source-${randomUUID()}`,
    });
    assert.equal(sourceSend.createdCount, 1);
    const submitted = await submitSurveyResponse({
        assignmentId: sourceSend.assignments[0]?.assignment.id ?? '',
        accountId: sourceCreator.accountId,
        userId: sourceCreator.userId,
        answers: [{ questionKey: 'score', value: 9 }],
    });
    assert.equal(submitted.ok, true);

    const destinationKey = `copy_${randomUUID()}`;
    const duplicate = await duplicateSurveyDefinition({
        sourceSurveyId: source.surveyId,
        sourceVersionId: source.versionId,
        key: destinationKey,
        title: 'Copied survey',
        createdByUserId: destinationCreator.userId,
    });
    assert.equal(duplicate.sourceVersionNumber, 1);
    assert.equal(duplicate.versionNumber, 1);
    const [destinationSurvey, destinationVersion, sourceQuestions, copied] =
        await Promise.all([
            getSurveyById(duplicate.surveyId),
            getSurveyVersion(duplicate.versionId),
            getSurveyQuestions(source.versionId),
            getSurveyQuestions(duplicate.versionId),
        ]);

    assert.equal(destinationSurvey?.key, destinationKey);
    assert.equal(destinationSurvey?.title, 'Copied survey');
    assert.equal(destinationSurvey?.status, 'draft');
    assert.equal(destinationSurvey?.activeVersionId, null);
    assert.equal(destinationSurvey?.createdByUserId, destinationCreator.userId);
    assert.equal(destinationSurvey?.category, 'delivery');
    assert.deepEqual(destinationSurvey?.metadata, {
        copied: 'definition-only',
    });
    assert.equal(destinationVersion?.versionNumber, 1);
    assert.equal(destinationVersion?.status, 'draft');
    assert.equal(destinationVersion?.publishedAt, null);
    assert.equal(destinationVersion?.archivedAt, null);
    assert.notEqual(copied[0]?.id, sourceQuestions[0]?.id);
    assert.deepEqual(
        copied.map(
            ({
                id: _id,
                versionId: _versionId,
                createdAt: _createdAt,
                ...question
            }) => question,
        ),
        sourceQuestions.map(
            ({
                id: _id,
                versionId: _versionId,
                createdAt: _createdAt,
                ...question
            }) => question,
        ),
    );

    const [sends, assignments, responses] = await Promise.all([
        storage()
            .select()
            .from(surveySends)
            .where(eq(surveySends.surveyId, duplicate.surveyId)),
        storage()
            .select()
            .from(surveyAssignments)
            .where(eq(surveyAssignments.surveyId, duplicate.surveyId)),
        storage()
            .select()
            .from(surveyResponses)
            .where(eq(surveyResponses.surveyId, duplicate.surveyId)),
    ]);
    assert.deepEqual(
        [sends.length, assignments.length, responses.length],
        [0, 0, 0],
    );
    await assert.rejects(
        duplicateSurveyDefinition({
            sourceSurveyId: source.surveyId,
            sourceVersionId: source.versionId,
            key: destinationKey,
            title: 'Key collision',
        }),
    );
});

test('survey definition rejects an invalid opinion scale step', async () => {
    createTestDb();

    await assert.rejects(
        createSurveyDefinition({
            key: `invalid_scale_${randomUUID()}`,
            title: 'Invalid scale',
            questions: [
                {
                    key: 'score',
                    title: 'Score',
                    type: 'opinion_scale',
                    settings: {
                        type: 'opinion_scale',
                        min: 0,
                        max: 10,
                        step: 0,
                    },
                },
            ],
        }),
        /Opinion scale step must evenly divide/u,
    );
    await assert.rejects(
        createSurveyDefinition({
            key: `uneven_scale_${randomUUID()}`,
            title: 'Uneven scale',
            questions: [
                {
                    key: 'score',
                    title: 'Score',
                    type: 'opinion_scale',
                    settings: {
                        type: 'opinion_scale',
                        min: 0,
                        max: 10,
                        step: 3,
                    },
                },
            ],
        }),
        /Opinion scale step must evenly divide/u,
    );
});

test('survey submission validates answers, prevents duplicates, and builds aggregates', async () => {
    createTestDb();

    const { surveyId, versionId } = await createPublishedSurvey();
    const { accountId, userId } = await createTestUser();
    const assignmentResult = await createSurveyAssignments({
        versionId,
        contextKey: `submit-${randomUUID()}`,
        recipients: [{ accountId, userId }],
    });
    const assignment = assignmentResult.assignments[0]?.assignment;
    assert.ok(assignment);

    const invalid = await submitSurveyResponse({
        assignmentId: assignment.id,
        accountId,
        userId,
        answers: [{ questionKey: 'score', value: 11 }],
    });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.status, 'invalid');

    const invalidStep = await submitSurveyResponse({
        assignmentId: assignment.id,
        accountId,
        userId,
        answers: [{ questionKey: 'score', value: 7 }],
    });
    assert.equal(invalidStep.ok, false);
    assert.equal(invalidStep.status, 'invalid');

    const submitted = await submitSurveyResponse({
        assignmentId: assignment.id,
        accountId,
        userId,
        answers: [
            { questionKey: 'score', value: 8 },
            { questionKey: 'comment', value: 'Dostava je bila brza.' },
            {
                questionKey: 'contact',
                value: { firstName: 'Ana', email: 'ana@example.com' },
            },
        ],
    });
    assert.equal(submitted.ok, true);

    const duplicate = await submitSurveyResponse({
        assignmentId: assignment.id,
        accountId,
        userId,
        answers: [{ questionKey: 'score', value: 7 }],
    });
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.status, 'already_submitted');

    const runtime = await getSurveyAssignmentRuntime({
        assignmentId: assignment.id,
        accountId,
        userId,
    });
    assert.equal(runtime?.assignment.status, 'submitted');
    assert.ok(runtime.response);

    const results = await getSurveyResultsAdmin({ surveyId });
    assert.ok(results);
    assert.equal(results.responses.length, 1);
    assert.ok(
        results.responses[0]?.answers.some(
            (answer) => answer.questionKey === 'score',
        ),
    );
    const workspaceDetails = await getSurveyWorkspaceAdminDetails(surveyId);
    assert.ok(workspaceDetails);
    assert.equal('results' in workspaceDetails, false);
    assert.deepEqual(results.numericAggregates, [
        {
            versionId,
            questionId: (await getSurveyQuestions(versionId))[0]?.id,
            questionKey: 'score',
            title: 'Score',
            count: 1,
            unansweredCount: 0,
            average: 8,
            median: 8,
            distribution: { '8': 1 },
            scoreMetadata: { internalScore: true },
        },
    ]);
});

test('survey response explorer filters, paginates, and protects version ownership', async () => {
    createTestDb();

    const { surveyId, versionId: firstVersionId } =
        await createPublishedSurvey();
    const firstUser = await createTestUser();
    const secondUser = await createTestUser();

    async function createResponse({
        accountId,
        contextKey,
        monthKey,
        score,
        userId,
    }: {
        accountId: string;
        contextKey: string;
        monthKey: string;
        score: number;
        userId: string;
    }) {
        const assignmentResult = await createSurveyAssignments({
            versionId: firstVersionId,
            contextKey,
            context: {
                monthKey,
                sourceWorkflow: contextKey.includes('beta') ? 'beta' : 'alpha',
            },
            recipients: [{ accountId, userId }],
        });
        const assignment = assignmentResult.assignments[0]?.assignment;
        assert.ok(assignment);
        const submitted = await submitSurveyResponse({
            assignmentId: assignment.id,
            accountId,
            userId,
            answers: [
                { questionKey: 'score', value: score },
                { questionKey: 'comment', value: `${contextKey} comment` },
            ],
        });
        assert.equal(submitted.ok, true);
        if (!submitted.ok) {
            throw new Error('Expected survey response to be submitted');
        }
        return submitted.responseId;
    }

    const firstResponseId = await createResponse({
        accountId: firstUser.accountId,
        userId: firstUser.userId,
        contextKey: 'delivery-alpha',
        monthKey: '2026-05',
        score: 4,
    });
    const secondResponseId = await createResponse({
        accountId: secondUser.accountId,
        userId: secondUser.userId,
        contextKey: 'delivery-beta',
        monthKey: '2026-06',
        score: 6,
    });

    const { versionId: secondVersionId } = await createSurveyDraftVersion(
        surveyId,
        {
            title: 'Test survey v2',
            description: 'Second version',
            questions: [
                {
                    key: 'score',
                    title: 'Score v2',
                    type: 'opinion_scale',
                    required: true,
                    settings: { type: 'opinion_scale', min: 1, max: 10 },
                    scoreMetadata: { internalScore: true },
                },
                {
                    key: 'comment',
                    title: 'Comment v2',
                    type: 'long_text',
                    required: false,
                    settings: { type: 'long_text', maxLength: 200 },
                },
            ],
        },
    );
    await publishSurveyVersion({ surveyId, versionId: secondVersionId });
    const thirdAssignmentResult = await createSurveyAssignments({
        versionId: secondVersionId,
        contextKey: 'delivery-gamma',
        context: {
            monthKey: '2026-06',
            sourceWorkflow: 'workflow-only-token',
        },
        recipients: [
            {
                accountId: firstUser.accountId,
                userId: firstUser.userId,
            },
        ],
    });
    const thirdAssignment = thirdAssignmentResult.assignments[0]?.assignment;
    assert.ok(thirdAssignment);
    const thirdSubmitted = await submitSurveyResponse({
        assignmentId: thirdAssignment.id,
        accountId: firstUser.accountId,
        userId: firstUser.userId,
        answers: [
            { questionKey: 'score', value: 10 },
            { questionKey: 'comment', value: 'gamma comment' },
        ],
    });
    assert.equal(thirdSubmitted.ok, true);
    if (!thirdSubmitted.ok) {
        throw new Error('Expected v2 survey response to be submitted');
    }
    const thirdResponseId = thirdSubmitted.responseId;

    const firstSubmittedAt = new Date('2026-06-01T10:00:00.000Z');
    const latestSubmittedAt = new Date('2026-06-02T10:00:00.000Z');
    await Promise.all([
        storage()
            .update(surveyResponses)
            .set({
                accountId: null,
                userId: null,
                submittedAt: firstSubmittedAt,
            })
            .where(eq(surveyResponses.id, firstResponseId)),
        storage()
            .update(surveyResponses)
            .set({
                submittedAt: latestSubmittedAt,
                source: 'typeform',
                metadata: {
                    campaign: 'summer-beta',
                    literalContext: 'rate_100%',
                },
            })
            .where(eq(surveyResponses.id, secondResponseId)),
        storage()
            .update(surveyResponses)
            .set({
                submittedAt: latestSubmittedAt,
                source: 'admin_import',
                metadata: { literalContext: 'rateX100Z' },
            })
            .where(eq(surveyResponses.id, thirdResponseId)),
    ]);

    const foreignSurvey = await createPublishedSurvey();
    const allResults = await getSurveyResponsePageAdmin({
        surveyId,
        page: 1,
        pageSize: 1,
    });
    assert.ok(allResults);
    assert.equal(allResults.totalCount, 3);
    assert.equal(allResults.pageCount, 3);
    assert.equal(allResults.responses.length, 1);
    assert.ok((allResults.responses[0]?.answers.length ?? 0) > 0);
    assert.ok(
        allResults.responses[0]?.answers.every(
            ({ answer }) =>
                answer.responseId === allResults.responses[0]?.response.id,
        ),
    );

    const latestIds = [secondResponseId, thirdResponseId].sort((left, right) =>
        right.localeCompare(left),
    );
    const secondPage = await getSurveyResponsePageAdmin({
        surveyId,
        page: 2,
        pageSize: 1,
    });
    const thirdPage = await getSurveyResponsePageAdmin({
        surveyId,
        page: 3,
        pageSize: 1,
    });
    const clampedPage = await getSurveyResponsePageAdmin({
        surveyId,
        page: 999,
        pageSize: 1,
    });
    const clampedPageSize = await getSurveyResponsePageAdmin({
        surveyId,
        pageSize: 999,
    });
    assert.deepEqual(
        [
            allResults.responses[0]?.response.id,
            secondPage?.responses[0]?.response.id,
            thirdPage?.responses[0]?.response.id,
        ],
        [...latestIds, firstResponseId],
    );
    assert.equal(clampedPage?.page, 3);
    assert.equal(clampedPage?.responses[0]?.response.id, firstResponseId);
    assert.equal(clampedPageSize?.pageSize, 100);
    assert.equal(clampedPageSize?.pageCount, 1);

    const responsePageWithoutAggregates = await getSurveyResponsePageAdmin({
        surveyId,
        page: 1,
        pageSize: 1,
        includeNumericAggregates: false,
    });
    assert.deepEqual(responsePageWithoutAggregates?.numericAggregates, []);

    assert.deepEqual(
        allResults.numericAggregates.map((aggregate) => ({
            versionId: aggregate.versionId,
            count: aggregate.count,
            unansweredCount: aggregate.unansweredCount,
            average: aggregate.average,
            median: aggregate.median,
        })),
        [
            {
                versionId: firstVersionId,
                count: 2,
                unansweredCount: 0,
                average: 5,
                median: 5,
            },
            {
                versionId: secondVersionId,
                count: 1,
                unansweredCount: 0,
                average: 10,
                median: 10,
            },
        ],
    );

    const firstVersionOnly = await getSurveyResponsePageAdmin({
        surveyId,
        versionId: firstVersionId,
    });
    assert.equal(firstVersionOnly?.appliedVersionId, firstVersionId);
    assert.equal(firstVersionOnly?.totalCount, 2);

    const foreignVersion = await getSurveyResponsePageAdmin({
        surveyId,
        versionId: foreignSurvey.versionId,
    });
    assert.equal(foreignVersion?.appliedVersionId, null);
    assert.equal(foreignVersion?.totalCount, 3);
    assert.ok(
        foreignVersion?.responses.every(
            ({ response }) => response.surveyId === surveyId,
        ),
    );

    const combined = await getSurveyResponsePageAdmin({
        surveyId,
        versionId: firstVersionId,
        accountId: secondUser.accountId,
        userId: secondUser.userId,
        monthKey: '2026-06',
        contextQuery: 'summer-beta',
        source: 'typeform',
        submittedFrom: new Date('2026-06-02T00:00:00.000Z'),
        submittedTo: new Date('2026-06-02T23:59:59.999Z'),
    });
    assert.equal(combined?.totalCount, 1);
    assert.equal(combined?.responses[0]?.response.id, secondResponseId);

    const monthResults = await getSurveyResponsePageAdmin({
        surveyId,
        monthKey: '2026-06',
    });
    const accountResults = await getSurveyResponsePageAdmin({
        surveyId,
        accountId: firstUser.accountId,
    });
    const sourceResults = await getSurveyResponsePageAdmin({
        surveyId,
        source: 'admin_import',
    });
    const userResults = await getSurveyResponsePageAdmin({
        surveyId,
        userId: secondUser.userId,
    });
    const fallbackUserResults = await getSurveyResponsePageAdmin({
        surveyId,
        userId: firstUser.userId,
    });
    const submittedFromResults = await getSurveyResponsePageAdmin({
        surveyId,
        submittedFrom: latestSubmittedAt,
    });
    const submittedToResults = await getSurveyResponsePageAdmin({
        surveyId,
        submittedTo: firstSubmittedAt,
    });
    const contextKeyResults = await getSurveyResponsePageAdmin({
        surveyId,
        contextQuery: 'delivery-alpha',
    });
    const contextJsonResults = await getSurveyResponsePageAdmin({
        surveyId,
        contextQuery: 'workflow-only-token',
    });
    const metadataResults = await getSurveyResponsePageAdmin({
        surveyId,
        contextQuery: 'summer-beta',
    });
    const literalContextResults = await getSurveyResponsePageAdmin({
        surveyId,
        contextQuery: 'rate_100%',
    });
    assert.equal(monthResults?.totalCount, 2);
    assert.equal(accountResults?.totalCount, 2);
    assert.equal(sourceResults?.totalCount, 1);
    assert.equal(sourceResults?.responses[0]?.response.id, thirdResponseId);
    assert.equal(userResults?.totalCount, 1);
    assert.equal(userResults?.responses[0]?.response.id, secondResponseId);
    assert.equal(fallbackUserResults?.totalCount, 2);
    assert.equal(submittedFromResults?.totalCount, 2);
    assert.equal(submittedToResults?.totalCount, 1);
    assert.equal(
        submittedToResults?.responses[0]?.response.id,
        firstResponseId,
    );
    assert.equal(contextKeyResults?.totalCount, 1);
    assert.equal(contextKeyResults?.responses[0]?.response.id, firstResponseId);
    assert.equal(contextJsonResults?.totalCount, 1);
    assert.equal(
        contextJsonResults?.responses[0]?.response.id,
        thirdResponseId,
    );
    assert.equal(metadataResults?.totalCount, 1);
    assert.equal(metadataResults?.responses[0]?.response.id, secondResponseId);
    assert.equal(literalContextResults?.totalCount, 1);
    assert.equal(
        literalContextResults?.responses[0]?.response.id,
        secondResponseId,
    );

    const detail = await getSurveyResponseAdmin({
        surveyId,
        responseId: secondResponseId,
    });
    assert.equal(detail?.version.id, firstVersionId);
    assert.equal(detail?.user?.id, secondUser.userId);
    assert.equal(detail?.answers.length, 3);
    assert.equal(
        await getSurveyResponseAdmin({
            surveyId: foreignSurvey.surveyId,
            responseId: secondResponseId,
        }),
        null,
    );
});

test('survey response export is filtered, bounded, ordered, and survey-owned', async () => {
    createTestDb();

    const { surveyId, versionId } = await createPublishedSurvey();
    const { accountId, userId } = await createTestUser();

    async function submitResponse(contextKey: string, score: number) {
        const assignmentResult = await createSurveyAssignments({
            versionId,
            contextKey,
            context: {
                monthKey: '2026-07',
                sourceWorkflow: 'export-test',
            },
            recipients: [{ accountId, userId }],
        });
        const assignment = assignmentResult.assignments[0]?.assignment;
        assert.ok(assignment);
        const result = await submitSurveyResponse({
            assignmentId: assignment.id,
            accountId,
            userId,
            answers: [
                { questionKey: 'score', value: score },
                {
                    questionKey: 'comment',
                    value: `Žetva "${contextKey}"\n=SUM(A1:A2)`,
                },
                {
                    questionKey: 'contact',
                    value: {
                        firstName: 'Ana',
                        lastName: 'Župan',
                        phone: '+385 91 000 0000',
                        email: 'ana@example.com',
                    },
                },
            ],
        });
        assert.equal(result.ok, true);
        if (!result.ok) {
            throw new Error('Expected survey response to be submitted');
        }
        return result.responseId;
    }

    const firstResponseId = await submitResponse('export-first', 6);
    const secondResponseId = await submitResponse('export-second', 8);
    await Promise.all([
        storage()
            .update(surveyResponses)
            .set({
                submittedAt: new Date('2026-07-26T10:00:00.000Z'),
            })
            .where(eq(surveyResponses.id, firstResponseId)),
        storage()
            .update(surveyResponses)
            .set({
                source: 'typeform',
                submittedAt: new Date('2026-07-26T11:00:00.000Z'),
            })
            .where(eq(surveyResponses.id, secondResponseId)),
    ]);

    const foreignSurvey = await createPublishedSurvey();
    const foreignAssignment = await createSurveyAssignments({
        versionId: foreignSurvey.versionId,
        contextKey: 'foreign-export',
        recipients: [{ accountId, userId }],
    });
    const foreignAssignmentRow = foreignAssignment.assignments[0]?.assignment;
    assert.ok(foreignAssignmentRow);
    const foreignSubmitted = await submitSurveyResponse({
        assignmentId: foreignAssignmentRow.id,
        accountId,
        userId,
        answers: [{ questionKey: 'score', value: 4 }],
    });
    assert.equal(foreignSubmitted.ok, true);
    if (!foreignSubmitted.ok) {
        throw new Error('Expected foreign survey response to be submitted');
    }

    const overLimit = await prepareSurveyResponseExportAdmin({
        surveyId,
        maximumResponseCount: 1,
    });
    assert.deepEqual(overLimit, {
        status: 'too_large',
        reason: 'responses',
    });

    const filtered = await prepareSurveyResponseExportAdmin({
        surveyId,
        maximumResponseCount: 10,
        source: 'typeform',
        accountId,
        userId,
        monthKey: '2026-07',
        contextQuery: 'export-second',
        submittedFrom: new Date('2026-07-26T00:00:00.000Z'),
        submittedTo: new Date('2026-07-26T23:59:59.999Z'),
    });
    assert.ok(filtered);
    assert.equal(filtered.status, 'ready');
    if (filtered.status !== 'ready') {
        throw new Error('Expected ready survey export');
    }
    assert.deepEqual(filtered.responseIds, [secondResponseId]);
    assert.ok(
        filtered.questions.every(
            (question) => question.versionId === versionId,
        ),
    );

    const all = await prepareSurveyResponseExportAdmin({
        surveyId,
        maximumResponseCount: 10,
        versionId: foreignSurvey.versionId,
    });
    assert.ok(all);
    assert.equal(all.status, 'ready');
    if (all.status !== 'ready') {
        throw new Error('Expected ready survey export');
    }
    assert.equal(all.appliedVersionId, null);
    assert.deepEqual(all.responseIds, [secondResponseId, firstResponseId]);

    const rows = await getSurveyResponseExportBatchAdmin({
        surveyId,
        responseIds: [
            secondResponseId,
            firstResponseId,
            foreignSubmitted.responseId,
        ],
    });
    assert.deepEqual(
        rows.map((row) => row.response.id),
        [secondResponseId, firstResponseId],
    );
    assert.ok(
        rows.every(
            (row) =>
                row.response.surveyId === surveyId &&
                row.version.surveyId === surveyId &&
                row.answers.every(
                    ({ answer, question }) =>
                        answer.responseId === row.response.id &&
                        question.versionId === row.response.versionId,
                ),
        ),
    );
    assert.deepEqual(
        rows[0]?.answers.find(({ question }) => question.key === 'contact')
            ?.answer.contactValue,
        {
            firstName: 'Ana',
            lastName: 'Župan',
            phone: '+385 91 000 0000',
            email: 'ana@example.com',
        },
    );
});

test('numeric aggregate helper counts skipped answers as unanswered', () => {
    const question = {
        id: 'question-score',
        key: 'score',
        type: 'opinion_scale',
        title: 'Score',
        description: null,
        sortOrder: 1,
        required: false,
        settings: { type: 'opinion_scale', min: 0, max: 10 },
        scoreMetadata: { internalScore: true },
        createdAt: new Date('2026-06-01T00:00:00.000Z'),
        versionId: 'version',
    } satisfies Awaited<ReturnType<typeof getSurveyQuestions>>[number];

    const aggregates = buildNumericAggregates(
        [question],
        [
            {
                response: {
                    id: 'response-1',
                    assignmentId: 'assignment-1',
                    surveyId: 'survey',
                    versionId: 'version',
                    accountId: 'account',
                    userId: 'user',
                    source: 'in_app',
                    status: 'submitted',
                    metadata: {},
                    importedExternalId: null,
                    startedAt: null,
                    submittedAt: new Date('2026-06-01T00:00:00.000Z'),
                    createdAt: new Date('2026-06-01T00:00:00.000Z'),
                },
                assignment: null,
                answers: [
                    {
                        id: 'answer-1',
                        responseId: 'response-1',
                        questionId: 'question-score',
                        questionKey: 'score',
                        type: 'opinion_scale',
                        numericValue: 4,
                        textValue: null,
                        contactValue: null,
                        skipped: false,
                        createdAt: new Date('2026-06-01T00:00:00.000Z'),
                    },
                ],
            },
            {
                response: {
                    id: 'response-2',
                    assignmentId: 'assignment-2',
                    surveyId: 'survey',
                    versionId: 'version',
                    accountId: 'account',
                    userId: 'user',
                    source: 'in_app',
                    status: 'submitted',
                    metadata: {},
                    importedExternalId: null,
                    startedAt: null,
                    submittedAt: new Date('2026-06-01T00:00:00.000Z'),
                    createdAt: new Date('2026-06-01T00:00:00.000Z'),
                },
                assignment: null,
                answers: [
                    {
                        id: 'answer-2',
                        responseId: 'response-2',
                        questionId: 'question-score',
                        questionKey: 'score',
                        type: 'opinion_scale',
                        numericValue: null,
                        textValue: null,
                        contactValue: null,
                        skipped: true,
                        createdAt: new Date('2026-06-01T00:00:00.000Z'),
                    },
                ],
            },
            {
                response: {
                    id: 'response-other-version',
                    assignmentId: null,
                    surveyId: 'survey',
                    versionId: 'other-version',
                    accountId: 'account',
                    userId: 'user',
                    source: 'in_app',
                    status: 'submitted',
                    metadata: {},
                    importedExternalId: null,
                    startedAt: null,
                    submittedAt: new Date('2026-06-01T00:00:00.000Z'),
                    createdAt: new Date('2026-06-01T00:00:00.000Z'),
                },
                assignment: null,
                answers: [],
            },
        ],
    );

    assert.deepEqual(aggregates, [
        {
            versionId: 'version',
            questionId: 'question-score',
            questionKey: 'score',
            title: 'Score',
            count: 1,
            unansweredCount: 1,
            average: 4,
            median: 4,
            distribution: { '4': 1 },
            scoreMetadata: { internalScore: true },
        },
    ]);
});

test('an empty delivery is rejected and concurrent zero ratings save once', async () => {
    createTestDb();
    const user = await createTestUser();
    const survey = await seedDeliverySatisfactionSurveyDefinition({
        publish: true,
    });
    const { assignments } = await createSurveyAssignments({
        surveyId: survey.id,
        recipients: [{ accountId: user.accountId }],
        contextKey: randomUUID(),
    });
    const args = { ...user, assignmentId: assignments[0].assignment.id };
    const blank = await submitSurveyResponse({
        ...args,
        answers: [{ questionKey: 'improvement_text', value: '  ' }],
    });
    assert.ok(!blank.ok && blank.status === 'invalid');
    assert.equal(
        (await getSurveyAssignmentRuntime(args))?.assignment.startedAt,
        null,
    );
    const submit = () =>
        submitSurveyResponse({
            ...args,
            answers: [{ questionKey: 'vegetable_quality', value: 0 }],
        });
    const results = await Promise.all([submit(), submit()]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.ok(results.some((r) => !r.ok && r.status === 'already_submitted'));
    assert.equal((await startSurveyAssignment(args))?.status, 'submitted');
    const analytics = await getSurveyAnalyticsAdmin({
        surveyId: survey.id,
        accountId: user.accountId,
        trendInterval: 'day',
    });
    assert.deepEqual(analytics?.engagement, [
        {
            versionId: survey.activeVersionId,
            eligible: 1,
            contacted: 0,
            firstAnswers: 1,
            meaningful: 1,
            completedAfterFirstAnswer: 1,
        },
    ]);
    await setSurveyPaused(survey.id, true);
    assert.equal(await ensureDeliverySatisfactionSurveyPublished(), null);
    await setSurveyPaused(survey.id, false);
    assert.equal(
        (await ensureDeliverySatisfactionSurveyPublished())?.version.id,
        survey.activeVersionId,
    );
});

test('open, start and submission agree on canceled and expired assignments', async () => {
    createTestDb();
    const user = await createTestUser();
    const { surveyId } = await createPublishedSurvey();
    for (const status of ['expired', 'canceled']) {
        const { assignments } = await createSurveyAssignments({
            surveyId,
            contextKey: randomUUID(),
            recipients: [user],
        });
        const args = { ...user, assignmentId: assignments[0].assignment.id };
        assert.equal((await startSurveyAssignment(args))?.status, 'started');
        if (status === 'expired')
            await storage()
                .update(surveyAssignments)
                .set({ expiresAt: new Date(0) })
                .where(eq(surveyAssignments.id, args.assignmentId));
        else await closeSurveyAssignments(surveyId);
        assert.equal(
            (await listAssignedSurveysForUser({ ...user, page: { limit: 5 } }))
                .length,
            0,
        );
        assert.equal((await startSurveyAssignment(args))?.status, status);
        const result = await submitSurveyResponse({
            ...args,
            answers: [{ questionKey: 'score', value: 2 }],
        });
        assert.ok(!result.ok && result.status === 'expired');
    }
});

test('failed channels retry once, pending handoffs block repeats, and reminders only reach open assignments', async () => {
    createTestDb();
    const user = await createTestUser();
    const other = await createTestUser();
    await storage()
        .insert(accountUsers)
        .values({ accountId: user.accountId, userId: other.userId });
    const { surveyId } = await createPublishedSurvey();
    const shared = { accountId: user.accountId };
    const params = {
        surveyId,
        requestId: randomUUID(),
        name: 'Invitation',
        contextKey: randomUUID(),
        audience: { type: 'explicit' as const, recipients: [shared] },
        channelPolicy: { inApp: true, email: true },
    };
    await assert.rejects(
        createSurveySend({
            ...params,
            channelPolicy: { inApp: false, email: false },
        }),
        /kanal/,
    );
    await assert.rejects(
        createSurveySend({
            ...params,
            audience: { type: 'users', userIds: [] },
        }),
    );
    await assert.rejects(
        createSurveySend({
            ...params,
            scheduledAt: new Date(Date.now() + 3600000),
        }),
    );
    await assert.rejects(
        createSurveySend({ ...params, expectedRecipients: [other] }),
    );
    assert.equal(
        (await getSurveyWorkspaceAdminDetails(surveyId))?.sendCount,
        0,
    );
    const sent = await createSurveySend(params);
    await assert.rejects(createSurveySend(params), /već pokrenuto/);
    const [destination] = await surveyDestinations(sent.preview.recipients);
    assert.equal(destination.emails.length, 2);
    assert.equal(sent.createdCount, 1);
    const assignmentId = sent.assignments[0].assignment.id;
    const notice = { assignmentId, channel: 'in_app' as const };
    const claim = await claimSurveyDelivery(notice);
    assert.ok(claim);
    assert.equal(await claimSurveyDelivery({ ...notice, mode: 'cron' }), null);
    await finishSurveyDelivery(claim.delivery.id, 'failed');
    assert.equal(
        (await getSurveyWorkspaceAdminDetails(surveyId))?.sends[0].status,
        'failed',
    );
    assert.equal(
        (await getSurveyDispatchWork(surveyId, params.requestId, 'retry'))
            .length,
        1,
    );
    const retry = () => claimSurveyDelivery({ ...notice, mode: 'retry' });
    const retries = await Promise.all([retry(), retry()]);
    assert.equal(retries.filter(Boolean).length, 1);
    const actual = retries.find((r) => r !== null);
    assert.ok(actual);
    await finishSurveyDelivery(actual.delivery.id, 'sent');
    assert.equal(await retry(), null);
    const email = await claimSurveyDelivery({
        assignmentId,
        channel: 'email',
        email: destination.emails[0],
    });
    assert.ok(email);
    assert.equal(
        await claimSurveyDelivery({
            assignmentId,
            channel: 'email',
            email: 'missing@example.com',
        }),
        null,
    );
    await finishSurveyDelivery(email.delivery.id, 'sent');
    const [counts] = await surveyDeliveryCounts([params.requestId]);
    assert.equal(counts.emails, 1);
    assert.equal(counts.notifications, 1);
    assert.equal(counts.failed, 0);
    assert.equal(counts.retryable, 0);
    const reminders = () =>
        getSurveyDispatchWork(surveyId, params.requestId, 'reminder');
    assert.equal((await reminders()).length, 0);
    await storage()
        .update(surveySendDeliveries)
        .set({ updatedAt: new Date(Date.now() - 90000000) })
        .where(eq(surveySendDeliveries.assignmentId, assignmentId));
    assert.equal((await reminders()).length, 1);
    assert.equal(
        (await surveyDeliveryCounts([params.requestId]))[0].reminders,
        1,
    );
    const reminder = await claimSurveyDelivery({ ...notice, mode: 'reminder' });
    assert.ok(reminder);
    await finishSurveyDelivery(reminder.delivery.id, 'sent');
    assert.equal((await reminders()).length, 0);
    assert.equal(
        await claimSurveyDelivery({ ...notice, mode: 'reminder' }),
        null,
    );
    await closeSurveyAssignments(surveyId);
    assert.equal(
        await claimSurveyDelivery({
            assignmentId,
            channel: 'email',
            email: destination.emails[1],
        }),
        null,
    );
});

test('triage and export share the same comment, score, send and admin-only follow-up filters', async () => {
    createTestDb();
    const user = await createTestUser();
    const { surveyId, versionId } = await createPublishedSurvey();
    const { send, assignments } = await createSurveySend({
        surveyId,
        name: 'Triage',
        contextKey: randomUUID(),
        audience: { type: 'explicit', recipients: [user] },
        channelPolicy: { inApp: true, email: false },
    });
    const result = await submitSurveyResponse({
        ...user,
        assignmentId: assignments[0].assignment.id,
        metadata: { adminFollowUp: 'done' },
        answers: [
            { questionKey: 'score', value: 0 },
            { questionKey: 'comment', value: 'Example' },
        ],
    });
    assert.ok(result.ok);
    const [score, comment] = await getSurveyQuestions(versionId);
    const filters = {
        surveyId,
        sendId: send.id,
        hasComment: true,
        score: 0,
        questionId: score.id,
    };
    assert.equal(
        (await getSurveyResponsePageAdmin({ ...filters, followUp: 'none' }))
            ?.totalCount,
        1,
    );
    assert.equal(
        (
            await getSurveyResponsePageAdmin({
                ...filters,
                questionId: comment.id,
            })
        )?.totalCount,
        0,
    );
    assert.equal(
        (await getSurveyResponsePageAdmin({ ...filters, sendId: randomUUID() }))
            ?.totalCount,
        0,
    );
    assert.equal(
        await setSurveyResponseFollowUp(
            randomUUID(),
            result.responseId,
            'open',
        ),
        false,
    );
    assert.equal(
        await setSurveyResponseFollowUp(surveyId, result.responseId, 'open'),
        true,
    );
    const csv = await prepareSurveyResponseExportAdmin({
        ...filters,
        followUp: 'open',
        maxScore: 0,
        maximumResponseCount: 5,
    });
    assert.ok(csv?.status === 'ready');
    assert.deepEqual(csv.responseIds, [result.responseId]);
});

test('branching validates selected options and never stores a hidden address', async () => {
    createTestDb();
    const user = await createTestUser();
    const { versionId, surveyId } = await createSurveyDefinition({
        key: randomUUID(),
        title: 'Gift',
        questions: [
            {
                key: 'name',
                title: 'Name',
                type: 'contact_info',
                required: true,
                settings: {
                    type: 'contact_info',
                    fields: ['first_name', 'last_name'],
                    requireAll: true,
                },
            },
            {
                key: 'method',
                title: 'Method',
                type: 'long_text',
                required: true,
                settings: {
                    type: 'long_text',
                    format: 'single_choice',
                    options: ['Delivery', 'Pickup'],
                },
            },
            {
                key: 'zip',
                title: 'Postal code',
                type: 'long_text',
                required: true,
                settings: {
                    type: 'long_text',
                    format: 'postal_code',
                    showWhen: { questionKey: 'method', equals: 'Delivery' },
                },
            },
            {
                key: 'choices',
                title: 'Options',
                type: 'long_text',
                settings: {
                    type: 'long_text',
                    format: 'multiple_choice',
                    options: ['A', 'B'],
                },
            },
        ],
    });
    await publishSurveyVersion({ versionId, surveyId });
    const submit = async (
        method: string,
        zip: string,
        choices: string[],
        lastName = 'Example',
    ) => {
        const { assignments } = await createSurveyAssignments({
            surveyId,
            contextKey: randomUUID(),
            recipients: [user],
        });
        return submitSurveyResponse({
            ...user,
            assignmentId: assignments[0].assignment.id,
            answers: [
                { questionKey: 'name', value: { firstName: 'Test', lastName } },
                { questionKey: 'method', value: method },
                { questionKey: 'zip', value: zip },
                { questionKey: 'choices', value: choices },
            ],
        });
    };
    assert.equal((await submit('Delivery', 'xyz', [])).ok, false);
    assert.equal((await submit('Delivery', '10000', [], '')).ok, false);
    assert.equal((await submit('Other', '10000', [])).ok, false);
    assert.equal((await submit('Pickup', '', ['C'])).ok, false);
    assert.equal((await submit('Delivery', '10000', ['A', 'B'])).ok, true);
    const result = await submit('Pickup', 'hidden', []);
    assert.ok(result.ok);
    const detail = await getSurveyResponseAdmin({
        surveyId,
        responseId: result.responseId,
    });
    const postal = detail?.answers.find((a) => a.question.key === 'zip');
    assert.equal(postal?.answer.skipped, true);
    assert.equal(postal?.answer.textValue, null);
});

test('an interrupted dispatch resumes only unclaimed destinations and rejects a stale confirmation atomically', async () => {
    createTestDb();
    const user = await createTestUser();
    const { surveyId } = await createPublishedSurvey();
    const params = {
        surveyId,
        requestId: randomUUID(),
        name: 'Interrupted',
        contextKey: randomUUID(),
        audience: { type: 'explicit' as const, recipients: [user] },
        channelPolicy: { inApp: true, email: true },
    };
    const destinations = await surveyDestinations([user]);
    await assert.rejects(
        createSurveySend({ ...params, expectedDestinations: [] }),
        /Publika/,
    );
    assert.equal(
        (await getSurveyWorkspaceAdminDetails(surveyId))?.sendCount,
        0,
    );
    const send = await createSurveySend({
        ...params,
        expectedDestinations: destinations,
    });
    const work = () => getSurveyDispatchWork(surveyId, send.send.id, 'retry');
    assert.equal((await work()).length, 2);
    const assignmentId = send.assignments[0].assignment.id;
    const pending = await claimSurveyDelivery({
        assignmentId,
        channel: 'in_app',
    });
    assert.ok(pending);
    const rows = await work();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].channel, 'email');
    const resumed = await claimSurveyDelivery({ ...rows[0], mode: 'retry' });
    assert.ok(resumed);
    await finishSurveyDelivery(resumed.delivery.id, 'sent');
    assert.equal((await work()).length, 0);
    const [counts] = await surveyDeliveryCounts([send.send.id]);
    assert.equal(counts.queued, 1);
    assert.equal(counts.ready, 0);
    assert.equal(counts.emails, 1);
});
