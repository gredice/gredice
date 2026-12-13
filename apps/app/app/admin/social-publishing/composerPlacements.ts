import {
    isMetaBufferDestination,
    normalizeDestination,
} from '../../../src/social/providers/setupDestinations';
import {
    type PostPlacement,
    type PublishingFormat,
    supportsStories,
} from '../../../src/social/publishingFormats';
import {
    type ChannelDraft,
    type ResolvedChannel,
    resolveChannel,
} from './composerModel';

export type Placement = ResolvedChannel & { placement: PostPlacement };

export function storyDestination({
    provider,
    destination,
}: Pick<ChannelDraft, 'provider' | 'destination'>) {
    return (
        supportsStories(provider) &&
        (provider !== 'facebook' ||
            !destination.trim() ||
            isMetaBufferDestination(
                normalizeDestination(provider, destination),
            ))
    );
}

// Preserve one chip per account, even when it produces two independent submissions.
export function composerPlacements(
    drafts: ChannelDraft[],
    format: PublishingFormat,
    feedMedia: string[],
    url: string,
    storyMedia: string[],
    storyBody: string,
    retryIds?: Set<string>,
) {
    const placements: Placement[] = [];
    const channels = drafts.map((draft) => {
        const feed = resolveChannel(draft, feedMedia, url);
        const supports = storyDestination(draft);
        const choice =
            format === 'both'
                ? (draft.format ?? (supports ? 'both' : 'feed'))
                : format;
        const selected: Placement[] = [];
        if (choice !== 'story' && (!retryIds || retryIds.has(draft.id))) {
            selected.push({ ...feed, placement: 'feed' });
        }
        const storyId = `${draft.id}-story`;
        if (
            choice !== 'feed' &&
            (supports || draft.format === 'story') &&
            (!retryIds || retryIds.has(storyId))
        ) {
            const story = resolveChannel(
                {
                    ...draft,
                    postType: 'story',
                    body: draft.story?.body ?? storyBody,
                    mediaUrl: draft.story?.mediaUrl,
                },
                storyMedia,
                '',
            );
            selected.push({
                ...story,
                placement: 'story',
                issue: supports
                    ? story.issue
                    : 'Za Facebook Story odaberi odredište u Bufferu.',
                target: {
                    ...story.target,
                    id: storyId,
                    mediaUrls: story.attachments.join('\n'),
                },
            });
        }
        placements.push(...selected);
        return {
            ...feed,
            issue: selected.length
                ? selected.find(({ issue }) => issue)?.issue
                : 'Ovaj kanal neće primiti Story.',
        };
    });
    return { channels, placements };
}
