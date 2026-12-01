import {
    adventReminderCategory,
    enqueueAdventReminder,
    getDueAdventReminderAccounts,
    neonPoolErrorDetails,
} from '@gredice/storage';
import { sendQueuedWebPushAttempts } from '../notifications/webPushSender';
import { getAdventReminderWindow } from './adventReminderPolicy';

const dependencies = {
    clock: () => new Date(),
    getWindow: getAdventReminderWindow,
    getDue: getDueAdventReminderAccounts,
    enqueue: enqueueAdventReminder,
    send: sendQueuedWebPushAttempts,
};

export async function runAdventReminderDispatch(deps = dependencies) {
    const now = deps.clock();
    const window = deps.getWindow(now);
    if (!window) return { queued: 0, failed: 0, push: null };

    const linkUrl = '/pregled-vrta?advent=open';
    const accountIds = await deps.getDue(window, now, 60);
    let queued = 0;
    let failed = 0;
    // Avoid holding locks on multiple account rows or contacting a provider in an account transaction.
    for (const accountId of accountIds) {
        try {
            if (
                await deps.enqueue({
                    accountId,
                    window,
                    linkUrl,
                    clock: deps.clock,
                })
            )
                queued += 1;
        } catch (error) {
            failed += 1;
            console.error('Advent reminder could not be queued', {
                campaignId: window.campaignId,
                day: window.day,
                // SQL driver errors can contain SQL parameters or connection credentials.
                error: {
                    ...neonPoolErrorDetails(error),
                    name:
                        error instanceof Error &&
                        /^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(error.name)
                            ? error.name
                            : 'Unknown',
                },
            });
        }
    }
    const push = await deps.send({
        limit: 60,
        category: adventReminderCategory(window.campaignId),
    });
    return { queued, failed, push };
}
