import { z } from 'zod';

const adventReminderCategoryPrefix = 'advent_reminder:';

export function adventReminderCategory(campaignId: string) {
    return `${adventReminderCategoryPrefix}${campaignId}`;
}

export function isAdventReminderCategory(category: string) {
    return category.startsWith(adventReminderCategoryPrefix);
}

export const adventReminderChannelSchema = z.enum(['in_app', 'push']);

export const adventReminderSettingsSchema = z.strictObject({
    enabled: z.boolean(),
    channel: adventReminderChannelSchema,
    minuteOfDay: z.int().min(0).max(1439),
    timeZone: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .refine((value) => {
            try {
                new Intl.DateTimeFormat('hr-HR', { timeZone: value });
                return !/^[+-]/.test(value);
            } catch {
                return false;
            }
        }),
});

export type AdventReminderSettings = z.infer<
    typeof adventReminderSettingsSchema
>;
