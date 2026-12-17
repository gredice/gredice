import { Button } from '@gredice/ui/Button';
import { Reset } from '@gredice/ui/icons';
import { useState } from 'react';
import { getSocialProviderDefinition } from '../../../src/social/providers/definitions';
import type { SocialPostProgress } from '../../../src/social/socialPublishingProgress';
import { useSocialPublishing } from './SocialPublishingProvider';

export function SocialPostRetry({ post }: { post: SocialPostProgress }) {
    const publishing = useSocialPublishing();
    const [error, setError] = useState<string>();
    if (!publishing || post.retryVersion === null) return null;
    const pending = publishing.pending.has(post.id);
    const provider = getSocialProviderDefinition(post.provider)?.label;
    const placement = post.postType === 'story' ? 'Story' : 'Objava';
    return (
        <>
            <Button
                size="xs"
                type="button"
                variant="outlined"
                startDecorator={<Reset aria-hidden className="size-3.5" />}
                aria-label={`Pokušaj ponovno · ${provider} · ${post.providerAccountKey} · ${post.destination} · ${placement} #${post.id}`}
                disabled={pending}
                loading={pending}
                onClick={async () => {
                    setError(undefined);
                    setError(await publishing.retry(post));
                }}
            >
                Pokušaj ponovno
            </Button>
            {error && (
                <p
                    role="alert"
                    className="w-full text-xs text-red-700 dark:text-red-300"
                >
                    {error}
                </p>
            )}
        </>
    );
}
