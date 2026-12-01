import {
    adventReminderCategory,
    enqueueAdventReminder,
    getDueAdventReminderAccounts,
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
                errorName: error instanceof Error ? error.name : 'Unknown',
            });
        }
    }
    const push = await deps.send({
        limit: 60,
        category: adventReminderCategory(window.campaignId),
    });
    return { queued, failed, push };
}
