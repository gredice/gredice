import type { CampaignDraft } from '../app/admin/communication/notifications/campaignDraft';
import type { ReviewedRequest } from '../app/admin/delivery/requests/progressDeliveryRequestGroup';

export async function reviewCampaignAction(
    draft: CampaignDraft,
    scheduledAt: Date | null,
) {
    return {
        campaign: {
            draft,
            id: 'campaign',
            status: 'draft',
            savedAt: new Date(),
            scheduledAt,
            targetCount: 20,
            userCount: 16,
            accountCount: 7,
        },
    };
}

export async function sendTestNotificationAction(draft: CampaignDraft) {
    document.documentElement.dataset.notificationTest = draft.content;
    return { success: true };
}

export async function campaignStatusAction(_id: string, action: string) {
    const data = document.documentElement.dataset;
    if (action === 'queue') {
        data.queued = String(Number(data.queued ?? '0') + 1);
        return { status: 'scheduled' };
    }
    return { status: 'cancelled' };
}

export async function progressDeliveryRequestGroupStatusAction(
    requests: ReviewedRequest[],
    mode: 'apply' | 'reconcile',
) {
    const data = document.documentElement.dataset;
    const retry = Boolean(data.reviewedIds);
    data.reviewMode = mode;
    if (!retry && mode === 'apply' && data.loseResponse) {
        throw new Error('Lost response');
    }
    data.reviewedIds = requests.map((row) => row.id).join(',');
    return {
        notificationFailed: false,
        outcomes: requests.map(({ id, state }) => {
            if (state === 'ready')
                return { id, currentState: 'fulfilled', result: 'applied' };
            if (state === 'pending')
                return retry
                    ? { id, currentState: 'confirmed', result: 'applied' }
                    : { id, currentState: state, result: 'failed' };
            return { id, currentState: state, result: 'ineligible' };
        }),
    };
}

export async function submitEmailForm(
    attachments: File[],
    _prevState: unknown,
    data: FormData,
) {
    const state = document.documentElement.dataset;
    state.submitted = JSON.stringify({
        ...Object.fromEntries(data),
        attachments: attachments.map((file) => file.name),
    });
    state.submits = String(Number(state.submits ?? '0') + 1);
    if (state.loseResponse) throw new Error('Lost response');
    return { success: true, emailId: 42 };
}

export async function previewEmail(message: string) {
    const paragraph = document.createElement('p');
    paragraph.textContent = message;
    return paragraph.outerHTML;
}

export async function createSurveyDefinitionAction() {
    return { success: false, message: 'Nacrt nije spremljen.' };
}
export const createSurveyDraftVersionAction = createSurveyDefinitionAction;
export const updateSurveyDraftVersionAction = createSurveyDefinitionAction;

export async function searchSurveyAudienceAction() {
    return [
        {
            accountId: 'racun-1',
            userId: 'korisnik-1',
            displayName: 'Ana Primjer',
        },
    ];
}

export async function previewSurveyAudienceAction(data: FormData) {
    return {
        success: true,
        preview: {
            targetCount: 1,
            userCount: 2,
            accountCount: 1,
            duplicateCount: 0,
            notificationCount: data.has('inApp') ? 1 : 0,
            emailCount: data.has('email') ? 2 : 0,
            sample: ['racun-1'],
            id: 'preview-id',
            fingerprint: 'preview',
        },
    };
}

export async function sendSurveyAction(data: FormData) {
    const confirmed =
        data.get('requestId') === 'preview-id' &&
        data.get('fingerprint') === 'preview';
    return {
        success: confirmed,
        message: confirmed ? 'Potvrđeno slanje.' : 'Nedostaje potvrda.',
    };
}
