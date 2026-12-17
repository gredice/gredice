import { Chip } from '@gredice/ui/Chip';
import type { SocialPostProgress } from '../../../src/social/socialPublishingProgress';

import { postStatuses } from './publishingModel';

export function SocialPostStatusChip({ post }: { post: SocialPostProgress }) {
    const status =
        post.status === 'failed' && post.retryVersion === null
            ? { label: 'Provjeri kanal', color: 'warning' as const }
            : postStatuses[post.status];
    return (
        <Chip size="sm" color={status.color} variant="soft">
            {status.label}
        </Chip>
    );
}
