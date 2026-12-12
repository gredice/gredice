import type { SocialProvider } from '@gredice/storage';
import { ExternalLink } from '@gredice/ui/icons';
import { isMetaBufferDestination } from '../../../../../../src/social/providers/setupDestinations';
import { socialProviderSetupGuides } from '../../../../../../src/social/providers/setupGuide';

export function SocialDestinationPreview({
    provider,
    target,
}: {
    provider: SocialProvider;
    target: string;
}) {
    const profile = target.replace(/^@/, '');
    const buffer = isMetaBufferDestination(target);
    const href = buffer
        ? `https://publish.buffer.com/channels/${target.slice('buffer:'.length)}/settings`
        : provider === 'reddit'
          ? `https://www.reddit.com/r/${target}/`
          : provider === 'x'
            ? `https://x.com/${profile}`
            : provider === 'tiktok'
              ? `https://www.tiktok.com/@${profile}`
              : provider === 'facebook'
                ? `https://www.facebook.com/${target}`
                : null;
    const label = buffer
        ? 'Kanal u Bufferu'
        : provider === 'whatsapp'
          ? 'Poruka ide na broj'
          : provider === 'threads' && target === 'me'
            ? 'Profil vlasnika tokena'
            : socialProviderSetupGuides[provider].destination;
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm">
            <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="font-medium wrap-anywhere">
                    {provider === 'reddit'
                        ? `r/${target}`
                        : provider === 'whatsapp'
                          ? `+${target}`
                          : target}
                </p>
            </div>
            {href && (
                <a
                    className="inline-flex items-center gap-1 text-xs font-medium underline-offset-4 hover:underline"
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                >
                    {buffer
                        ? 'Otvori kanal'
                        : provider === 'reddit'
                          ? 'Otvori zajednicu'
                          : provider === 'facebook'
                            ? 'Otvori stranicu'
                            : 'Otvori profil'}
                    <ExternalLink aria-hidden className="size-3.5" />
                </a>
            )}
        </div>
    );
}
