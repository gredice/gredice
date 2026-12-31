/**
 * Lists every call on the page and takes a moment, so a test can count what
 * was really sent and see the button wait.
 */
export async function send(...call: unknown[]) {
    const { dataset } = document.documentElement;
    dataset.sent = JSON.stringify([...JSON.parse(dataset.sent ?? '[]'), call]);
    await new Promise((resolve) => setTimeout(resolve, 300));
}

const formAction = (name: string) => (data: FormData) =>
    send(name, Object.fromEntries(data));

/** For forms that show the answer. Set `data-refused` to have it refused. */
const answeredAction =
    (name: string) => async (_previous: unknown, data: FormData) => {
        await send(name, Object.fromEntries(data));
        return document.documentElement.dataset.refused
            ? { success: false, message: 'Nije spremljeno.' }
            : { success: true, message: 'Spremljeno.' };
    };

/** Refuses the draft until a test sets `data-survey-saved`. */
const surveyAction =
    (name: string) => async (_previous: unknown, data: FormData) => {
        await send(name, Object.fromEntries(data));
        return document.documentElement.dataset.surveySaved
            ? {
                  success: true,
                  message: 'Nacrt je spremljen.',
                  surveyId: 'anketa',
                  versionId: 'verzija-3',
              }
            : { success: false, message: 'Nacrt nije spremljen.' };
    };

export const approveAchievementAction = (id: number) => send('approve', id);
export const denyAchievementAction = (id: number) => send('deny', id);

export const approveCommunityEditRequestAction = (id: number) =>
    send('approveEdit', id);
export const rejectCommunityEditRequestAction = (id: number) =>
    send('rejectEdit', id);
export const markCommunityEditRequestConflictedAction = (id: number) =>
    send('conflictEdit', id);

export const assignFarmUserAction = answeredAction('farmUser');
export const updateFarmSlackChannelAction = answeredAction('farmSlack');
export const updateFarmSnowAccumulationAction = answeredAction('farmSnow');
export const createSensorAction = answeredAction('sensor');
export const setAccountReferralCodeAction = answeredAction('setCode');
export const clearAccountUsedReferralCodeAction = answeredAction('clearCode');

export const prepareAdvent2026GiftSurvey = formAction('adventSurvey');
export const markAdvent2026GiftFulfilled = (id: string) => send('gift', id);

export const createSurveyDefinitionAction = surveyAction('createSurvey');
export const createSurveyDraftVersionAction = surveyAction('createVersion');
export const updateSurveyDraftVersionAction = surveyAction('updateVersion');
export const createSurveyTemplateDraftAction = (id: string) =>
    send('templateDraft', id);
export const publishSurveyVersionAction = formAction('publishSurvey');
export const seedDeliverySatisfactionSurveyAction = formAction('seedSurvey');
export const followUpSurveyAction = (
    surveyId: string,
    responseId: string,
    data: FormData,
) => send('followUp', surveyId, responseId, data.get('state'));
