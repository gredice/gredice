'use server';

import { createHash, randomUUID } from 'node:crypto';
import {
    isEmailProviderSubmissionUncertainError,
    sendEmail,
} from '@gredice/email/acs';
import { isSurveyTextFormat, type SurveyCondition } from '@gredice/js/surveys';
import {
    adventGiftSurveyRecipients,
    archiveSurvey,
    claimSurveyDelivery,
    closeSurveyAssignments,
    createNotificationWithStatus,
    createSurveyDefinition,
    createSurveyDraftVersion,
    createSurveySend,
    DELIVERY_SATISFACTION_SURVEY_KEY,
    deliverySatisfactionSurveyTemplate,
    duplicateSurveyDefinition,
    finishSurveyDelivery,
    getSurveyById,
    getSurveyDispatchWork,
    getSurveyVersion,
    previewSurveyAudience,
    publishSurveyVersion,
    type SurveyQuestionInput,
    type SurveyQuestionSettings,
    type SurveySendAudience,
    searchSurveyMembers,
    seedDeliverySatisfactionSurveyDefinition,
    setSurveyPaused,
    setSurveyResponseFollowUp,
    surveyDestinations,
    updateSurveyDraftVersion,
} from '@gredice/storage';
import {
    advent2026EndsAt,
    advent2026SurveyContextKey,
    advent2026SurveyKey,
} from '@gredice/storage/adventPhysicalGiftSurveyContract';
import MarkdownEmailTemplate from '@gredice/transactional/emails/markdown';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { KnownPages } from '../../../src/KnownPages';
import { advent2026Survey } from '../occasions/advent2026Survey';

type ContactQuestionSettings = Extract<
    SurveyQuestionSettings,
    { type: 'contact_info' }
>;

export type SurveyActionState = {
    success?: boolean;
    message?: string;
    surveyId?: string;
    versionId?: string;
};

export type SurveyPreviewActionState = SurveyActionState & {
    preview?: {
        id: string;
        fingerprint: string;
        targetCount: number;
        accountCount: number;
        userCount: number;
        emailCount: number;
        notificationCount: number;
        duplicateCount: number;
        sample: string[];
    };
};

function revalidateSurveyWorkspace(surveyId?: string | null) {
    revalidatePath(KnownPages.Surveys);
    if (!surveyId) return;
    revalidatePath(KnownPages.Survey(surveyId));
    revalidatePath(KnownPages.SurveyDesign(surveyId));
    revalidatePath(KnownPages.SurveySends(surveyId));
    revalidatePath(KnownPages.SurveyResponses(surveyId));
    revalidatePath(KnownPages.SurveyStatistics(surveyId));
}

function textField(formData: FormData, key: string) {
    const value = formData.get(key);
    return typeof value === 'string' ? value.trim() : '';
}

function boolField(formData: FormData, key: string) {
    return formData.get(key) === 'on' || formData.get(key) === 'true';
}

function splitIds(value: string) {
    return value
        .split(/[\s,]+/u)
        .map((item) => item.trim())
        .filter(Boolean);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown) {
    return typeof value === 'string' ? value.trim() : '';
}

function optionalStringValue(value: unknown) {
    const normalized = stringValue(value);
    return normalized || null;
}

function booleanValue(value: unknown) {
    return value === true || value === 'true';
}

function hasOwn(value: Record<string, unknown>, key: string) {
    return Object.hasOwn(value, key);
}

function numberValue(value: unknown, fallback: number) {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === 'string') {
        const parsed = Number.parseInt(value, 10);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return fallback;
}

function parseQuestionSettings(
    type: SurveyQuestionInput['type'],
    value: unknown,
): SurveyQuestionSettings {
    const settings = isRecord(value) ? value : {};
    const condition = settings.showWhen;
    let showWhen: SurveyCondition | undefined;
    if (isRecord(condition) && typeof condition.questionKey === 'string') {
        if (typeof condition.equals === 'string')
            showWhen = {
                questionKey: condition.questionKey,
                equals: condition.equals,
            };
        else if (typeof condition.atMost === 'number')
            showWhen = {
                questionKey: condition.questionKey,
                atMost: condition.atMost,
            };
    }
    if (condition !== undefined && !showWhen)
        throw new Error('Provjeri uvjet pitanja.');
    if (type === 'opinion_scale') {
        return {
            type: 'opinion_scale',
            showWhen,
            min: numberValue(settings.min, 0),
            max: numberValue(settings.max, 10),
            ...(hasOwn(settings, 'step')
                ? { step: numberValue(settings.step, 1) }
                : {}),
            ...(hasOwn(settings, 'minLabel')
                ? { minLabel: optionalStringValue(settings.minLabel) }
                : {}),
            ...(hasOwn(settings, 'maxLabel')
                ? { maxLabel: optionalStringValue(settings.maxLabel) }
                : {}),
        };
    }
    if (type === 'contact_info') {
        const fields: ContactQuestionSettings['fields'] = Array.isArray(
            settings.fields,
        )
            ? settings.fields
                  .map(stringValue)
                  .filter(
                      (
                          field,
                      ): field is
                          | 'first_name'
                          | 'last_name'
                          | 'phone'
                          | 'email' =>
                          field === 'first_name' ||
                          field === 'last_name' ||
                          field === 'phone' ||
                          field === 'email',
                  )
            : [];
        if (!fields.length)
            throw new Error('Odaberi barem jedno kontaktno polje.');
        return {
            type: 'contact_info',
            showWhen,
            requireAll: settings.requireAll === true,
            fields,
            ...(hasOwn(settings, 'phoneDefaultCountry')
                ? {
                      phoneDefaultCountry: optionalStringValue(
                          settings.phoneDefaultCountry,
                      ),
                  }
                : {}),
        };
    }
    return {
        type: 'long_text',
        showWhen,
        format: isSurveyTextFormat(settings.format)
            ? settings.format
            : undefined,
        options: Array.isArray(settings.options)
            ? settings.options.map(stringValue)
            : undefined,
        ...(hasOwn(settings, 'maxLength')
            ? { maxLength: numberValue(settings.maxLength, 2000) }
            : {}),
        ...(hasOwn(settings, 'placeholder')
            ? { placeholder: optionalStringValue(settings.placeholder) }
            : {}),
    };
}

function parseQuestions(value: unknown): SurveyQuestionInput[] {
    if (!Array.isArray(value)) {
        throw new Error('Questions payload must be an array');
    }

    return value.map((item, index) => {
        if (!isRecord(item)) {
            throw new Error(`Question ${index + 1} is invalid`);
        }
        const type = stringValue(item.type);
        if (
            type !== 'opinion_scale' &&
            type !== 'long_text' &&
            type !== 'contact_info'
        ) {
            throw new Error(`Question ${index + 1} has an unsupported type`);
        }
        const scoreMetadata = isRecord(item.scoreMetadata)
            ? {
                  ...(hasOwn(item.scoreMetadata, 'internalScore')
                      ? {
                            internalScore: booleanValue(
                                item.scoreMetadata.internalScore,
                            ),
                        }
                      : {}),
                  ...(hasOwn(item.scoreMetadata, 'publicScore')
                      ? {
                            publicScore: booleanValue(
                                item.scoreMetadata.publicScore,
                            ),
                        }
                      : {}),
                  ...(hasOwn(item.scoreMetadata, 'npsLike')
                      ? {
                            npsLike: booleanValue(item.scoreMetadata.npsLike),
                        }
                      : {}),
              }
            : undefined;

        return {
            key: stringValue(item.key),
            title: stringValue(item.title),
            description: optionalStringValue(item.description),
            type,
            required: booleanValue(item.required),
            settings: parseQuestionSettings(type, item.settings),
            scoreMetadata,
        };
    });
}

function questionsFromForm(formData: FormData) {
    const raw = textField(formData, 'questionsJson');
    if (!raw) {
        throw new Error('Dodaj barem jedno pitanje.');
    }
    return parseQuestions(JSON.parse(raw));
}

function versionDefinitionFromForm(
    formData: FormData,
    metadata?: Record<string, unknown>,
) {
    return {
        title: textField(formData, 'title'),
        description: textField(formData, 'description') || null,
        introTitle: textField(formData, 'introTitle') || null,
        introDescription: textField(formData, 'introDescription') || null,
        thankYouTitle: textField(formData, 'thankYouTitle') || null,
        thankYouDescription: textField(formData, 'thankYouDescription') || null,
        metadata,
        questions: questionsFromForm(formData),
    };
}

export async function createSurveyDefinitionAction(
    _prevState: SurveyActionState,
    formData: FormData,
): Promise<SurveyActionState> {
    try {
        const { userId } = await auth(['admin']);
        const created = await createSurveyDefinition({
            key: textField(formData, 'key'),
            title: textField(formData, 'title'),
            description: textField(formData, 'description') || null,
            category: textField(formData, 'category') || 'general',
            introTitle: textField(formData, 'introTitle') || null,
            introDescription: textField(formData, 'introDescription') || null,
            thankYouTitle: textField(formData, 'thankYouTitle') || null,
            thankYouDescription:
                textField(formData, 'thankYouDescription') || null,
            createdByUserId: userId,
            questions: questionsFromForm(formData),
        });
        revalidateSurveyWorkspace(created.surveyId);
        return {
            success: true,
            message: 'Anketa je spremljena kao nacrt.',
            surveyId: created.surveyId,
            versionId: created.versionId,
        };
    } catch (error) {
        return {
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : 'Anketu nije moguće spremiti.',
        };
    }
}

export async function createSurveyDraftVersionAction(
    _prevState: SurveyActionState,
    formData: FormData,
): Promise<SurveyActionState> {
    try {
        await auth(['admin']);
        const surveyId = textField(formData, 'surveyId');
        const sourceVersionId = textField(formData, 'sourceVersionId');
        const sourceVersion = sourceVersionId
            ? await getSurveyVersion(sourceVersionId)
            : null;
        if (sourceVersionId && sourceVersion?.surveyId !== surveyId) {
            throw new Error('Izvorna verzija ankete nije pronađena.');
        }
        const { versionId, versionNumber } = await createSurveyDraftVersion(
            surveyId,
            versionDefinitionFromForm(formData, sourceVersion?.metadata),
        );
        revalidateSurveyWorkspace(surveyId);
        return {
            success: true,
            message: sourceVersion
                ? `Nacrt v${versionNumber} stvoren je iz v${sourceVersion.versionNumber}.`
                : `Nova verzija v${versionNumber} spremljena je kao nacrt.`,
            surveyId,
            versionId,
        };
    } catch (error) {
        return {
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : 'Verziju nije moguće spremiti.',
        };
    }
}

export async function updateSurveyDraftVersionAction(
    _prevState: SurveyActionState,
    formData: FormData,
): Promise<SurveyActionState> {
    try {
        await auth(['admin']);
        const surveyId = textField(formData, 'surveyId');
        const versionId = textField(formData, 'versionId');
        const target = await getSurveyVersion(versionId);
        if (!target || target.surveyId !== surveyId) {
            throw new Error('Nacrt verzije ankete nije pronađen.');
        }
        const updated = await updateSurveyDraftVersion({
            surveyId,
            versionId,
            definition: versionDefinitionFromForm(formData, target.metadata),
        });
        revalidateSurveyWorkspace(surveyId);
        return {
            success: true,
            message: `Promjene nacrta v${updated.versionNumber} su spremljene.`,
            surveyId,
            versionId,
        };
    } catch (error) {
        return {
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : 'Promjene nacrta nije moguće spremiti.',
        };
    }
}

export async function duplicateSurveyDefinitionAction(input: {
    sourceSurveyId: string;
    sourceVersionId: string;
    key: string;
    title: string;
}): Promise<SurveyActionState> {
    try {
        const { userId } = await auth(['admin']);
        const created = await duplicateSurveyDefinition({
            ...input,
            createdByUserId: userId,
        });
        revalidateSurveyWorkspace(input.sourceSurveyId);
        revalidateSurveyWorkspace(created.surveyId);
        return {
            success: true,
            message: `Anketa „${input.title.trim()}” v${created.versionNumber} stvorena je iz v${created.sourceVersionNumber}.`,
            surveyId: created.surveyId,
            versionId: created.versionId,
        };
    } catch (error) {
        return {
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : 'Anketu nije moguće duplicirati.',
        };
    }
}

export async function seedDeliverySatisfactionSurveyAction(formData: FormData) {
    const { userId } = await auth(['admin']);
    const publish = boolField(formData, 'publish');
    await seedDeliverySatisfactionSurveyDefinition({
        createdByUserId: userId,
        publish,
    });
    revalidateSurveyWorkspace();
}

export async function createSurveyTemplateDraftAction(surveyId: string) {
    await auth(['admin']);
    const survey = await getSurveyById(surveyId);
    const template =
        survey?.key === advent2026SurveyKey
            ? advent2026Survey
            : survey?.key === DELIVERY_SATISFACTION_SURVEY_KEY
              ? deliverySatisfactionSurveyTemplate
              : null;
    if (!template || survey?.status === 'archived')
        throw new Error('Predložak nije dostupan.');
    const { versionId } = await createSurveyDraftVersion(surveyId, template);
    revalidateSurveyWorkspace(surveyId);
    redirect(KnownPages.SurveyDesignEdit(surveyId, versionId));
}

export async function changeSurveyInvitationStateAction(
    surveyId: string,
    action: 'pause' | 'resume' | 'close',
) {
    await auth(['admin']);
    if (action === 'close') await closeSurveyAssignments(surveyId);
    else if (action === 'pause' || action === 'resume')
        await setSurveyPaused(surveyId, action === 'pause');
    revalidateSurveyWorkspace(surveyId);
}

export async function publishSurveyVersionAction(formData: FormData) {
    await auth(['admin']);
    const surveyId = textField(formData, 'surveyId');
    const versionId = textField(formData, 'versionId');
    await publishSurveyVersion({ surveyId, versionId });
    revalidateSurveyWorkspace(surveyId);
}

export async function archiveSurveyAction(formData: FormData) {
    await auth(['admin']);
    await archiveSurvey(textField(formData, 'surveyId'));
    revalidateSurveyWorkspace(textField(formData, 'surveyId'));
}

export async function archiveSurveyByIdAction(
    surveyId: string,
): Promise<SurveyActionState> {
    try {
        await auth(['admin']);
        await archiveSurvey(surveyId);
        revalidateSurveyWorkspace(surveyId);
        return {
            success: true,
            message: 'Anketa i njezine verzije su arhivirane.',
            surveyId,
        };
    } catch (error) {
        return {
            success: false,
            message:
                error instanceof Error
                    ? error.message
                    : 'Anketu nije moguće arhivirati.',
        };
    }
}

async function buildAudience(formData: FormData): Promise<SurveySendAudience> {
    const targetType = textField(formData, 'targetType');
    if (targetType === 'advent-2026') {
        if (textField(formData, 'surveyKey') !== advent2026SurveyKey) {
            throw new Error('Odaberi anketu za adventski poklon.');
        }
        return {
            type: 'explicit',
            recipients: await adventGiftSurveyRecipients(),
        };
    }

    const accountIds = splitIds(textField(formData, 'accountIds'));
    const userIds = splitIds(textField(formData, 'userIds'));

    if (targetType === 'shared')
        return {
            type: 'explicit',
            recipients: accountIds.map((accountId) => ({ accountId })),
        };
    if (targetType === 'accounts') {
        return { type: 'accounts', accountIds };
    }
    if (targetType === 'users') {
        return {
            type: 'users',
            userIds,
            accountIds: accountIds.length > 0 ? accountIds : undefined,
        };
    }

    const recipients: Array<{ accountId: string; userId?: string | null }> = [];
    for (const line of textField(formData, 'explicitRecipients').split(
        /\n+/u,
    )) {
        const parts = line
            .split(/[,\s]+/u)
            .map((item) => item.trim())
            .filter(Boolean);
        if (parts.length !== 2)
            throw new Error(
                `Redak ${recipients.length + 1} treba sadržavati ID računa i korisnika.`,
            );
        const [accountId, userId] = parts;
        if (accountId) {
            recipients.push({ accountId, userId: userId ?? null });
        }
    }
    return { type: 'explicit', recipients };
}

export async function searchSurveyAudienceAction(query: string) {
    await auth(['admin']);
    return searchSurveyMembers(query.slice(0, 120));
}

async function resolvePlan(data: FormData, userId: string, id: string) {
    const survey = await getSurveyById(textField(data, 'surveyId'));
    if (
        survey?.status !== 'published' ||
        !survey.activeVersionId ||
        survey.activeVersionId !== textField(data, 'versionId')
    )
        throw new Error('Provjeri objavljenu verziju ankete.');
    if (survey.metadata.paused === true)
        throw new Error('Provjeri status ankete. Slanje je pauzirano.');
    const advent = survey.key === advent2026SurveyKey;
    if (advent !== (textField(data, 'targetType') === 'advent-2026'))
        throw new Error('Provjeri ciljanje ankete.');
    const channelPolicy = {
        inApp: advent || boolField(data, 'inApp'),
        email: !advent && boolField(data, 'email'),
    };
    if (!channelPolicy.inApp && !channelPolicy.email)
        throw new Error('Odaberi barem jedan kanal.');
    const audience = await buildAudience(data);
    const preview = await previewSurveyAudience(audience);
    const supplied =
        audience.type === 'explicit'
            ? audience.recipients.length
            : audience.type === 'accounts'
              ? audience.accountIds.length
              : audience.userIds.length;
    const matched =
        audience.type === 'explicit'
            ? preview.targetCount
            : audience.type === 'accounts'
              ? preview.accountCount
              : preview.userCount;
    const missing =
        audience.type === 'accounts'
            ? audience.accountIds.filter(
                  (id) => !preview.recipients.some((r) => r.accountId === id),
              )
            : audience.type === 'users'
              ? audience.userIds.filter(
                    (id) => !preview.recipients.some((r) => r.userId === id),
                )
              : audience.recipients.flatMap((row, i) =>
                    preview.recipients.some(
                        (r) =>
                            r.accountId === row.accountId &&
                            (r.userId ?? null) === (row.userId ?? null),
                    )
                        ? []
                        : [String(i + 1)],
                );
    if (missing.length || preview.unmatchedRecipientCount)
        throw new Error(
            'Nepoznati redci ili primatelji · ' +
                missing.slice(0, 10).join(', '),
        );
    if (!matched) throw new Error('Nema primatelja za odabranu publiku.');
    const destinations = await surveyDestinations(preview.recipients);
    if (
        destinations.some(
            (d) =>
                !d.members.length || (!channelPolicy.inApp && !d.emails.length),
        )
    )
        throw new Error('Neki primatelji nemaju dostupan kanal.');
    const name = textField(data, 'name') || survey.title;
    const fingerprint = createHash('sha256')
        .update(
            JSON.stringify([
                id,
                userId,
                survey.id,
                survey.activeVersionId,
                name,
                channelPolicy,
                destinations,
            ]),
        )
        .digest('hex');
    const summary = {
        id,
        fingerprint,
        accountCount: preview.accountCount,
        targetCount: preview.targetCount,
        userCount: new Set(destinations.flatMap((d) => d.members)).size,
        emailCount: channelPolicy.email
            ? destinations.reduce((n, d) => n + d.emails.length, 0)
            : 0,
        notificationCount: channelPolicy.inApp ? destinations.length : 0,
        duplicateCount: supplied - matched,
        sample: destinations
            .slice(0, 3)
            .map((d) => d.accountId + (d.userId ? ` / ${d.userId}` : '')),
    };
    return {
        survey,
        advent,
        channelPolicy,
        destinations,
        summary,
        name,
        audience,
        recipients: preview.recipients,
    };
}

function actionFailure(error: unknown): SurveyActionState {
    return {
        success: false,
        message:
            error instanceof Error &&
            /^(Provjeri|Odaberi|Neki |Nepoznati|Nema |Publika|Slanje je već|Anketu možeš|Redak )/.test(
                error.message,
            )
                ? error.message
                : 'Radnja nije potvrđena. Provjeri povijest slanja prije ponovnog pokušaja.',
    };
}

export async function previewSurveyAudienceAction(
    data: FormData,
): Promise<SurveyPreviewActionState> {
    const { userId } = await auth(['admin']);
    try {
        const { summary } = await resolvePlan(data, userId, randomUUID());
        return { success: true, preview: summary };
    } catch (error) {
        return actionFailure(error);
    }
}

function gardenSurveyUrl(assignmentId: string) {
    const origin =
        process.env.GREDICE_GARDEN_APP_URL ??
        process.env.NEXT_PUBLIC_GREDICE_GARDEN_ORIGIN ??
        'https://vrt.gredice.com';
    return new URL(
        `/ankete/${encodeURIComponent(assignmentId)}`,
        origin,
    ).toString();
}

async function sendSurveyEmail({
    assignmentId,
    email,
    surveyTitle,
}: {
    assignmentId: string;
    email: string;
    surveyTitle: string;
}) {
    const surveyUrl = gardenSurveyUrl(assignmentId);
    await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to: email,
        subject: `Gredice - ${surveyTitle}`,
        template: MarkdownEmailTemplate({
            previewText: surveyTitle,
            content: [
                `# ${surveyTitle}`,
                '',
                'Voljeli bismo čuti tvoje dojmove. Kratku anketu možeš ispuniti unutar Gredica.',
                '',
                `[Ispuni anketu](${surveyUrl})`,
            ].join('\n'),
        }),
        templateName: 'survey-manual',
        messageType: 'survey',
        metadata: {
            surveyAssignmentId: assignmentId,
        },
    });
}

export async function followUpSurveyAction(
    surveyId: string,
    responseId: string,
    data: FormData,
) {
    await auth(['admin']);
    const state = data.get('state');
    if (state !== 'open' && state !== 'done' && state !== 'none')
        throw new Error('Nepoznato stanje.');
    if (!(await setSurveyResponseFollowUp(surveyId, responseId, state)))
        throw new Error('Odgovor više nije dostupan.');
    revalidatePath(KnownPages.SurveyResponses(surveyId));
}

type DispatchTask = {
    assignmentId: string;
    channel: 'email' | 'in_app';
    email?: string | null;
    mode: 'initial' | 'retry' | 'reminder';
};
async function dispatch(task: DispatchTask) {
    const claim = await claimSurveyDelivery(task);
    if (!claim) return 'skipped';
    const { delivery, assignment, survey, reminder } = claim;
    const advent = survey.key === advent2026SurveyKey;
    let notificationId: string | null = null;
    try {
        if (task.channel === 'email' && task.email) {
            await sendSurveyEmail({
                assignmentId: assignment.id,
                email: task.email,
                surveyTitle: survey.title,
            });
        } else if (assignment.accountId) {
            const url = gardenSurveyUrl(assignment.id);
            const result = await createNotificationWithStatus(
                {
                    accountId: assignment.accountId,
                    userId: assignment.userId,
                    header: (reminder ? 'Podsjetnik · ' : '📋 ') + survey.title,
                    content: advent
                        ? 'Ispuni anketu da dogovorimo uručenje tvojeg adventskog poklona.'
                        : 'Ispuni kratku anketu i pomozi nam poboljšati Gredice.',
                    linkUrl: url,
                    actionUrl: url,
                    actionLabel: 'Ispuni anketu',
                    category: 'survey',
                    type: 'survey_assignment',
                    timestamp: new Date(),
                    metadata: { surveyAssignmentId: assignment.id },
                },
                {
                    idempotencyKey:
                        (reminder
                            ? 'survey-reminder:'
                            : advent
                              ? 'advent-2026-survey:'
                              : 'survey-invite:') + assignment.id,
                    ...(advent ? { routeDelivery: false } : {}),
                },
            );
            notificationId = result.notificationId;
        }
    } catch (error) {
        if (isEmailProviderSubmissionUncertainError(error)) return 'uncertain';
        await finishSurveyDelivery(delivery.id, 'failed');
        return 'failed';
    }
    await finishSurveyDelivery(delivery.id, 'sent', notificationId);
    return 'sent';
}

async function runDispatch(surveyId: string, tasks: DispatchTask[]) {
    const counts = { sent: 0, skipped: 0, failed: 0, uncertain: 0 };
    for (const task of tasks) counts[await dispatch(task)]++;
    revalidateSurveyWorkspace(surveyId);
    return {
        success: !counts.failed && !counts.uncertain,
        surveyId,
        message: `Poslano ${counts.sent} · preskočeno ${counts.skipped} · neuspjelo ${counts.failed} · nepotvrđeno ${counts.uncertain}.`,
    };
}

export async function sendSurveyAction(
    data: FormData,
): Promise<SurveyActionState> {
    const { accountId, userId } = await auth(['admin']);
    try {
        const id = textField(data, 'requestId');
        const plan = await resolvePlan(data, userId, id);
        if (
            !/^[a-f0-9-]{36}$/.test(id) ||
            plan.summary.fingerprint !== textField(data, 'fingerprint')
        )
            throw new Error('Publika se promijenila. Ponovi pregled.');
        if (plan.advent && Date.now() < advent2026EndsAt)
            throw new Error(
                'Anketu možeš poslati nakon završetka adventskog kalendara.',
            );
        const send = await createSurveySend({
            surveyId: plan.survey.id,
            versionId: plan.survey.activeVersionId ?? undefined,
            requestId: id,
            expectedDestinations: plan.destinations,
            name: plan.name,
            audience: plan.audience,
            expectedRecipients: plan.recipients,
            channelPolicy: plan.channelPolicy,
            contextKey: plan.advent
                ? advent2026SurveyContextKey
                : `manual:${id}`,
            context: {
                sourceWorkflow: plan.advent
                    ? advent2026SurveyKey
                    : 'admin_manual_send',
            },
            createdByUserId: userId,
            createdFromAccountId: accountId,
        });
        const tasks: DispatchTask[] = [];
        for (const { assignment, duplicate } of send.assignments) {
            if (duplicate) continue;
            const destination = plan.destinations.find(
                (d) =>
                    d.accountId === assignment.accountId &&
                    d.userId === assignment.userId,
            );
            if (!destination) continue;
            if (plan.channelPolicy.inApp)
                tasks.push({
                    assignmentId: assignment.id,
                    channel: 'in_app',
                    mode: 'initial',
                });
            if (plan.channelPolicy.email)
                for (const email of destination.emails)
                    tasks.push({
                        assignmentId: assignment.id,
                        channel: 'email',
                        email,
                        mode: 'initial',
                    });
        }
        return await runDispatch(plan.survey.id, tasks);
    } catch (error) {
        return actionFailure(error);
    }
}

export async function repeatSurveyDeliveryAction(
    surveyId: string,
    sendId: string,
    mode: 'retry' | 'reminder',
): Promise<SurveyActionState> {
    await auth(['admin']);
    if (mode !== 'retry' && mode !== 'reminder')
        return { success: false, message: 'Nepoznata radnja.' };
    try {
        const work = await getSurveyDispatchWork(surveyId, sendId, mode);
        if (!work.length)
            return {
                success: false,
                message: 'Nema otvorenih dodjela za ovu radnju.',
            };
        return await runDispatch(
            surveyId,
            work.map((row) => ({ ...row, mode })),
        );
    } catch (error) {
        return actionFailure(error);
    }
}
