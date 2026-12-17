import { Chip } from '@gredice/ui/Chip';
import type { SocialPostProgress } from '../../../src/social/socialPublishingProgress';

import { postStatuses } from './publishingModel';

export function SocialPostStatusChip({ post }: { post: SocialPostProgress }) {
    const status = post.uncertain
        ? { label: 'Provjeri kanal', color: 'warning' as const }
        : post.status === 'submitted' && !post.nextCheckAt
          ? { label: 'Poslano', color: 'neutral' as const }
          : post.status === 'published' && post.provider === 'whatsapp'
            ? { label: 'Dostavljeno', color: 'success' as const }
            : postStatuses[post.status];
    return (
        <Chip size="sm" color={status.color} variant="soft">
            {status.label}
        </Chip>
    );
}

const checkTime = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    timeStyle: 'short',
});

export function SocialConfirmationNotice({
    post,
}: {
    post: SocialPostProgress;
}) {
    if (post.status !== 'submitted') return null;
    return (
        <p className="w-full text-xs text-muted-foreground">
            {post.nextCheckAt
                ? post.provider === 'whatsapp'
                    ? 'Čeka se potvrda dostave.'
                    : `Automatska provjera oko ${checkTime.format(post.nextCheckAt)}.`
                : 'Provjeri na platformi. Automatska potvrda nije dostupna.'}
        </p>
    );
}
