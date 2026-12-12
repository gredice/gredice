import type { SocialProvider } from '@gredice/storage';
import Image from 'next/image';
import brandIcon from '../../apple-icon.png';
import { SocialIntegrationIcon } from '../settings/integrations/social/_components/SocialIntegrationIcon';

export function PublishingAvatar({
    provider,
    compact = false,
}: {
    provider: SocialProvider;
    compact?: boolean;
}) {
    return (
        <span
            aria-hidden
            className="relative isolate shrink-0 rounded-lg bg-green-900"
        >
            <Image
                src={brandIcon}
                alt=""
                width={compact ? 32 : 44}
                height={compact ? 32 : 44}
                unoptimized
                className="rounded-lg mix-blend-screen"
            />
            <SocialIntegrationIcon
                provider={provider}
                className={`absolute -bottom-0.5 -right-0.5 bg-background ring-2 ${compact ? 'size-4 ring-card' : 'size-5 ring-background'}`}
            />
        </span>
    );
}
