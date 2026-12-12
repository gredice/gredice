import { getNextDeliveryRequestStatus } from './DeliveryRequestStatusFlow';

export type ReviewedRequest = {
    id: string;
    state: string;
    slotId: number | null;
};

export type GroupOutcome = {
    id: string;
    result:
        | 'applied'
        | 'reconciled'
        | 'ineligible'
        | 'missing'
        | 'changed'
        | 'moved'
        | 'failed'
        | 'unknown';
    currentState?: string;
};

type Dependencies = {
    getRequest: (
        id: string,
    ) => Promise<{ state: string; slot?: { id: number } | null } | undefined>;
    advance: (request: ReviewedRequest) => Promise<boolean>;
    notifyGroup: (ids: string[]) => Promise<void>;
};

async function reconcile(
    { id, state, slotId }: ReviewedRequest,
    getRequest: Dependencies['getRequest'],
): Promise<GroupOutcome> {
    try {
        const request = await getRequest(id);
        if (!request) return { id, result: 'missing' };
        const currentState = request.state;
        if ((request.slot?.id ?? null) !== slotId)
            return { id, result: 'moved', currentState };
        if (currentState === getNextDeliveryRequestStatus(state))
            return { id, result: 'reconciled', currentState };
        return {
            id,
            result: currentState === state ? 'failed' : 'changed',
            currentState,
        };
    } catch {
        return { id, result: 'unknown' };
    }
}

export async function progressDeliveryRequestGroup({
    requests,
    mode,
    dependencies,
}: {
    requests: ReviewedRequest[];
    mode: 'apply' | 'reconcile';
    dependencies: Dependencies;
}) {
    const outcomes: GroupOutcome[] = [];
    const progressed: string[] = [];
    const seen = new Set<string>();
    for (const request of requests) {
        const { id, state } = request;
        if (seen.has(id)) continue;
        seen.add(id);
        const next = getNextDeliveryRequestStatus(state);
        if (!next) {
            outcomes.push({ id, result: 'ineligible', currentState: state });
            continue;
        }
        if (mode === 'apply') {
            try {
                if (await dependencies.advance(request)) {
                    progressed.push(id);
                    outcomes.push({
                        id,
                        result: 'applied',
                        currentState: next,
                    });
                    continue;
                }
            } catch {
                // A failed response can follow a committed event. Read it back
                // before making this entry available for another attempt.
            }
        }
        outcomes.push(await reconcile(request, dependencies.getRequest));
    }
    let notificationFailed = false;
    if (progressed.length) {
        try {
            await dependencies.notifyGroup(progressed);
        } catch {
            notificationFailed = true;
        }
    }
    return { outcomes, notificationFailed };
}
