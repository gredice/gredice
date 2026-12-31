import type {
    getSurveyWorkspaceAdminDetails,
    SelectSurvey,
    SelectSurveyResponse,
    SelectSurveyVersion,
    SurveyResponsePage,
} from '@gredice/storage';

const earlier = new Date('2026-12-01T12:00:00Z');

const survey = {
    id: 'anketa',
    key: 'delivery_satisfaction',
    title: 'Zadovoljstvo dostavom',
    description: null,
    category: 'delivery',
    status: 'published',
    activeVersionId: 'verzija-1',
    metadata: {},
    createdByUserId: null,
    createdAt: earlier,
    updatedAt: earlier,
    archivedAt: null,
} satisfies SelectSurvey;

const published = {
    id: 'verzija-1',
    surveyId: survey.id,
    versionNumber: 1,
    status: 'published',
    title: survey.title,
    description: null,
    introTitle: null,
    introDescription: null,
    thankYouTitle: null,
    thankYouDescription: null,
    metadata: {},
    createdAt: earlier,
    updatedAt: earlier,
    publishedAt: earlier,
    archivedAt: null,
} satisfies SelectSurveyVersion;

const draft = {
    ...published,
    id: 'verzija-2',
    versionNumber: 2,
    status: 'draft',
    publishedAt: null,
} satisfies SelectSurveyVersion;

export const surveyDetails = {
    survey,
    versions: [draft, published],
    questionGroups: [
        { version: draft, questions: [] },
        { version: published, questions: [] },
    ],
    sendCount: 0,
    sendPage: 1,
    deliveryCounts: [],
    sends: [],
    assignments: [],
} satisfies Awaited<ReturnType<typeof getSurveyWorkspaceAdminDetails>>;

const response = {
    id: 'odgovor-1',
    assignmentId: null,
    surveyId: survey.id,
    versionId: published.id,
    accountId: 'racun-1',
    userId: null,
    source: 'in_app',
    status: 'submitted',
    metadata: { adminFollowUp: 'open' },
    importedExternalId: null,
    startedAt: null,
    submittedAt: earlier,
    createdAt: earlier,
} satisfies SelectSurveyResponse;

export const surveyResults = {
    survey,
    versions: [published],
    questions: [],
    responses: [
        {
            response,
            assignment: null,
            version: published,
            accountId: 'racun-1',
            user: null,
            answers: [],
        },
    ],
    numericAggregates: [],
    totalCount: 1,
    page: 1,
    pageSize: 25,
    pageCount: 1,
    appliedVersionId: null,
} satisfies SurveyResponsePage;
