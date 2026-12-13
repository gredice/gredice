import type { SocialProvider } from '@gredice/storage';
import type { KnowledgeFields } from '@gredice/storage/knowledge';

export type PublishingFormat = NonNullable<KnowledgeFields['publishingFormat']>;
export type PostPlacement = Exclude<PublishingFormat, 'both'>;

export const publishingFormatLabels = {
    feed: 'Objava',
    story: 'Story',
    both: 'Oboje',
} satisfies Record<PublishingFormat, string>;

export function supportsStories(provider: SocialProvider) {
    return provider === 'instagram' || provider === 'facebook';
}
