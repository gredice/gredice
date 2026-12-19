import { dayKeyToUtcDate, timeZoneDayKey } from '@gredice/js/dates';
import type { SelectSocialPost, SocialPostType } from '@gredice/storage';
import type {
    KnowledgeFields,
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSort,
} from '@gredice/storage/knowledge';
import type { ChipProps } from '@gredice/ui/Chip';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import { KnownPages } from '../../../src/KnownPages';
import {
    getSocialProviderDefinition,
    isPostTypeSupportedByProvider,
    socialPostTypeLabels,
    socialProviderDefinitions,
} from '../../../src/social/providers/definitions';
import {
    type PublishingFormat,
    supportsStories,
} from '../../../src/social/publishingFormats';
import { nextProgressRead } from '../../../src/social/socialPublishingProgress';
import { plannerOrder } from '../projects/boardModel';
import { localTime } from '../social-publishing/composerModel';
import {
    effectivePostType,
    mediaProcessingStatus,
    postStatuses,
    postTime,
} from '../social-publishing/publishingModel';

export const plannerStatuses = [
    { value: 'idea', label: 'Ideja', color: 'neutral' },
    { value: 'draft', label: 'Skica', color: 'info' },
    { value: 'review', label: 'Za pregled', color: 'warning' },
    { value: 'published', ...postStatuses.published },
] satisfies { value: string; label: string; color: ChipProps['color'] }[];

const deliveryStatuses = [
    'scheduled',
    'queued',
    'submitting',
    'submitted',
] as const;
export const allPlannerStatuses = [
    ...plannerStatuses,
    { value: 'delivered', label: 'Dostavljeno', color: 'success' as const },
    { value: 'processing', ...mediaProcessingStatus },
    ...deliveryStatuses.map((value) => ({ value, ...postStatuses[value] })),
    {
        value: 'manual',
        label: 'Provjeri na platformi',
        color: 'neutral' as const,
    },
];

const clock = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    timeStyle: 'short',
});

// Calendar days are in Zagreb, but the composer's input uses browser time.
export function plannerSchedule(day: string, now = Date.now()) {
    const midday = Date.parse(`${day}T10:00:00Z`);
    const suggestion = new Date(Math.max(midday, now + 30 * 60_000));
    if (timeZoneDayKey(suggestion, 'Europe/Zagreb') === day)
        return localTime(suggestion);
    const nextMinute = new Date(now + 60_000);
    return timeZoneDayKey(nextMinute, 'Europe/Zagreb') === day
        ? localTime(nextMinute)
        : '';
}

function validPostUrl(value: unknown) {
    return (
        typeof value === 'string' &&
        /^https?:\/\//i.test(value) &&
        URL.canParse(value)
    );
}

function validMedia(item: unknown) {
    return (
        item !== null &&
        typeof item === 'object' &&
        'url' in item &&
        validPostUrl(item.url) &&
        (!('type' in item) || item.type === 'image' || item.type === 'video')
    );
}

// Deliveries belong to publishing. They have no editable Knowledge document,
// section or revision, and must never be passed to a board mutation.
export function plannerPosts(posts: SelectSocialPost[]) {
    const groups = new Map<string, number>();
    return posts.flatMap((post) => {
        const { status, provider } = post;
        if (
            status === 'created' ||
            status === 'failed' ||
            status === 'canceled'
        )
            return [];
        const time = postTime(post);
        const type = effectivePostType(post);
        const channel =
            getSocialProviderDefinition(provider)?.label ?? provider;
        const title = post.title?.trim() || '';
        const body = post.body?.trim() || '';
        const url = post.url?.trim() || '';
        const content = title || body || url;
        const text = content || post.providerAccountKey;
        const groupTitle =
            type === 'story' ? 'Story bez opisa' : 'Objava bez opisa';
        const fields: KnowledgeFields = {
            plannedDate: timeZoneDayKey(time, 'Europe/Zagreb'),
            channels: [channel],
            publishingFormat: type === 'story' ? 'story' : 'feed',
            contentType: socialPostTypeLabels[type],
            status:
                status === 'published' && provider === 'whatsapp'
                    ? 'delivered'
                    : status === 'submitting' && nextProgressRead(post)
                      ? 'processing'
                      : status === 'submitted' && !nextProgressRead(post)
                        ? 'manual'
                        : status,
        };
        // Compare original content before truncation. Only a numeric identifier
        // crosses the server boundary, never the matching text or media URLs.
        let groupId = post.id;
        const media = post.mediaUrls ?? [];
        const linkPost =
            url &&
            type === 'link' &&
            isPostTypeSupportedByProvider(provider, type);
        if (
            Array.isArray(media) &&
            media.every(validMedia) &&
            (!url || validPostUrl(url)) &&
            (title || body || media.length || linkPost)
        ) {
            const key = JSON.stringify([
                fields.plannedDate,
                fields.publishingFormat,
                title,
                body,
                url,
                media,
            ]);
            groupId = groups.get(key) ?? post.id;
            groups.set(key, groupId);
        }
        return [
            {
                kind: 'post' as const,
                groupId,
                ...(content ? {} : { groupTitle }),
                id: `post-${post.id}`,
                postId: post.id,
                provider,
                time: clock.format(time),
                title: text.length > 120 ? `${text.slice(0, 120)}…` : text,
                fields,
            },
        ];
    });
}

export type PlannerPost = ReturnType<typeof plannerPosts>[number];
export type CalendarPost = PlannerPost & { deliveries?: PlannerPost[] };
export type PlannerEntry = KnowledgeItem | CalendarPost;

export function plannerPostHref(post: PlannerPost) {
    return `${KnownPages.SocialPublishing}?view=all&post=${post.postId}#${post.id}`;
}

// Group only visible deliveries, preserving the first matching slot in the
// filtered calendar. Repeated posts on one provider need separate cards.
export function calendarEntries(items: PlannerEntry[]) {
    const entries: PlannerEntry[] = [];
    const groups = new Map<
        number,
        (PlannerPost & { deliveries: PlannerPost[] })[]
    >();
    for (const item of items) {
        if (item.kind !== 'post') {
            entries.push(item);
            continue;
        }
        const cards = groups.get(item.groupId) ?? [];
        const match = cards.find(
            (card) =>
                !card.deliveries.some(
                    (post) => post.provider === item.provider,
                ),
        );
        if (match) {
            match.deliveries.push(item);
            if (match.groupTitle) match.title = match.groupTitle;
        } else {
            const card = { ...item, deliveries: [item] };
            cards.push(card);
            groups.set(item.groupId, cards);
            entries.push(card);
        }
    }
    return entries;
}

export function plannerStatus(item: PlannerEntry) {
    const statuses =
        item.kind === 'post' ? allPlannerStatuses : plannerStatuses;
    return (
        statuses.find((s) => s.value === item.fields.status) ??
        plannerStatuses[0]
    );
}

export function plannerDate(value: string | undefined) {
    return value && dayKeyToUtcDate(value) ? value : '';
}

const dateFormat = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

export function plannerDateLabel(value: string | undefined) {
    const date = dayKeyToUtcDate(value ?? '');
    return date ? dateFormat.format(date) : 'Bez datuma';
}

export function changeMonth(month: string, steps: number) {
    const date = dayKeyToUtcDate(`${month}-01`);
    if (!date) return month;
    date.setUTCMonth(date.getUTCMonth() + steps);
    return date.getUTCFullYear() > 9999 || date.getUTCFullYear() < 1000
        ? month
        : date.toISOString().slice(0, 7);
}

// Older plans stored Story beside platform names. Keep the free-form
// content type independent of the delivery format.
function isStoryMarker(channel: string) {
    return channel.trim().toLowerCase() === 'story';
}

export function planFormat(fields: KnowledgeFields): PublishingFormat {
    return (
        fields.publishingFormat ??
        (fields.channels?.some(isStoryMarker) ? 'story' : 'feed')
    );
}

// Imported plans may use e.g. "Linkedin" alongside the current "LinkedIn".
export function channelLabel(channel: string) {
    const key = channel.trim().toLowerCase();
    return (
        socialProviderDefinitions.find(
            ({ name, label }) => name === key || label.toLowerCase() === key,
        )?.label ?? channel
    );
}

export function planChannels(channels: string[] = []) {
    return [
        ...new Set(
            channels
                .filter((channel) => !isStoryMarker(channel))
                .map(channelLabel),
        ),
    ];
}

export function plannerChannels(items: KnowledgeItem[]) {
    return Array.from(
        new Set([
            ...socialProviderDefinitions.map((definition) => definition.label),
            ...items.flatMap((item) => planChannels(item.fields.channels)),
        ]),
    );
}

export function filterPlans<T extends PlannerEntry>(
    items: T[],
    filters: {
        query: string;
        owner: string;
        channel: string;
        format?: string;
        status: string;
        sectionId: string;
    },
    sort?: KnowledgeSort,
) {
    const words = normalizeAdminNavSearch(filters.query)
        .split(/\s+/u)
        .filter(Boolean);
    return items
        .filter((item) => {
            if (
                item.kind !== 'post' &&
                (item.kind !== 'social' || item.trashedAt)
            )
                return false;
            if (
                filters.sectionId &&
                (item.kind === 'post' || item.sectionId !== filters.sectionId)
            )
                return false;
            if (filters.owner && item.fields.owner !== filters.owner)
                return false;
            if (filters.format && planFormat(item.fields) !== filters.format)
                return false;
            if (
                filters.channel &&
                !planChannels(item.fields.channels).includes(
                    channelLabel(filters.channel),
                )
            )
                return false;
            if (filters.status && plannerStatus(item).value !== filters.status)
                return false;
            if (!words.length) return true;
            const text = normalizeAdminNavSearch(
                [
                    item.title,
                    item.fields.caption,
                    item.fields.owner,
                    item.fields.contentType,
                    ...planChannels(item.fields.channels),
                    ...(item.kind === 'post' ? [] : [item.body, ...item.tags]),
                ].join(' '),
            );
            return words.every((word) => text.includes(word));
        })
        .sort(
            sort
                ? plannerOrder(sort)
                : (a, b) =>
                      (b.fields.plannedDate ?? '').localeCompare(
                          a.fields.plannedDate ?? '',
                      ) ||
                      (a.kind === 'post' ? a.time : '').localeCompare(
                          b.kind === 'post' ? b.time : '',
                      ) ||
                      a.title.localeCompare(b.title, 'hr'),
        );
}

export function createPlan(
    sectionId: string,
    plannedDate?: string,
    status = 'idea',
): KnowledgeSave {
    return {
        sectionId,
        kind: 'social',
        title: '',
        body: '',
        fields: { status, plannedDate },
        tags: [],
        parentId: null,
        position: 0,
    };
}

export function moveMedia(ids: string[], index: number, delta: number) {
    const target = index + delta;
    if (index < 0 || index >= ids.length || target < 0 || target >= ids.length)
        return ids;
    const next = [...ids];
    const [value] = next.splice(index, 1);
    next.splice(target, 0, value);
    return next;
}

export function planProviders(
    channels: string[] = [],
    format: PublishingFormat = 'feed',
) {
    const labels = new Set(channels.map((channel) => channel.toLowerCase()));
    return socialProviderDefinitions.filter(
        ({ label, name }) =>
            (labels.has(label.toLowerCase()) || labels.has(name)) &&
            (format !== 'story' || supportsStories(name)),
    );
}

export function validPlanCaption(caption?: string) {
    return (
        Boolean(caption?.trim()) &&
        !/notion-file-block:|\/(?:api\/|admin\/)?knowledge(?:\/|\b)/i.test(
            caption ?? '',
        )
    );
}

// The editorial body can contain confidential notes and file URLs. Only a
// separate caption is allowed into the composer, on explicit review handoff.
export function planHandoff(
    item: KnowledgeItem,
    canEdit: boolean,
    channel: string,
    version: string,
) {
    const caption = item.fields.caption?.trim();
    if (
        !canEdit ||
        item.kind !== 'social' ||
        item.trashedAt ||
        item.fields.status !== 'review' ||
        String(item.version) !== version ||
        !caption ||
        !validPlanCaption(caption)
    )
        return null;
    const format = planFormat(item.fields);
    const planned = planProviders(item.fields.channels, format);
    const all = channel === 'all';
    if (all && planned.length < 2) return null;
    const definition = all
        ? planned[0]
        : planned.find(({ name }) => name === channel);
    if (!definition) return null;
    const postType: SocialPostType =
        format === 'story' ? 'story' : definition.supportedPostTypes[0];
    const includesStories = all
        ? planned.some(({ name }) => supportsStories(name))
        : supportsStories(definition.name);
    const deliveryFormat: PublishingFormat = includesStories ? format : 'feed';
    return {
        provider: definition.name,
        caption,
        postType,
        ...(item.fields.publishingFormat || format === 'story'
            ? { format: deliveryFormat }
            : {}),
        ...(all ? { providers: planned.map(({ name }) => name) } : {}),
    };
}
