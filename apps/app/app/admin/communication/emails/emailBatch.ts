import type { EmailMessageSummary } from '@gredice/storage';

const dateFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    hour: '2-digit',
    minute: '2-digit',
});

// Keep the sort key and grouping consistent, even if delivery was delayed.
// Send only the first public recipient to the scrolling list.
export function emailRow(message: EmailMessageSummary) {
    const { id, subject, recipients, status, attachmentCount, createdAt } =
        message;
    const contact = recipients.to[0];
    const day = dateFormat.format(createdAt);
    return {
        id,
        subject,
        status,
        attachmentCount,
        day: day[0].toLocaleUpperCase('hr') + day.slice(1),
        time: timeFormat.format(createdAt),
        name: contact?.displayName || contact?.address || 'Bez primatelja',
        address: contact?.address,
        extra: Math.max(0, recipients.to.length - 1),
    };
}

export type EmailRow = ReturnType<typeof emailRow>;
export type EmailBatch = { messages: EmailRow[]; hasMore: boolean };
