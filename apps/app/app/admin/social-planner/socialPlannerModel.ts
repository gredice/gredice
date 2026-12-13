import { dayKeyToUtcDate } from '@gredice/js/dates';
import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSort,
} from '@gredice/storage/knowledge';
import type { ChipProps } from '@gredice/ui/Chip';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import { socialProviderDefinitions } from '../../../src/social/providers/definitions';
import { plannerOrder } from '../projects/boardModel';

export const plannerStatuses = [
    { value: 'idea', label: 'Ideja', color: 'neutral' },
    { value: 'draft', label: 'Skica', color: 'info' },
    { value: 'review', label: 'Za pregled', color: 'warning' },
    { value: 'published', label: 'Objavljeno', color: 'success' },
] satisfies { value: string; label: string; color: ChipProps['color'] }[];

export function plannerStatus(item: KnowledgeItem) {
    return (
        plannerStatuses.find((s) => s.value === item.fields.status) ??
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

export function plannerChannels(items: KnowledgeItem[]) {
    return Array.from(
        new Set([
            ...socialProviderDefinitions.map((definition) => definition.label),
            'Story',
            ...items.flatMap((item) => item.fields.channels ?? []),
        ]),
    );
}

export function filterPlans(
    items: KnowledgeItem[],
    filters: {
        query: string;
        owner: string;
        channel: string;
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
            if (item.kind !== 'social' || item.trashedAt) return false;
            if (filters.sectionId && item.sectionId !== filters.sectionId)
                return false;
            if (filters.owner && item.fields.owner !== filters.owner)
                return false;
            if (
                filters.channel &&
                !item.fields.channels?.includes(filters.channel)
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
                    item.body,
                    ...item.tags,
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
                      ) || a.title.localeCompare(b.title, 'hr'),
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

export function planProviders(channels: string[] = []) {
    const labels = new Set(channels.map((channel) => channel.toLowerCase()));
    return socialProviderDefinitions.filter(
        ({ label, name }) =>
            labels.has(label.toLowerCase()) || labels.has(name),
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
    const planned = planProviders(item.fields.channels);
    const all = channel === 'all';
    if (all && planned.length < 2) return null;
    const definition = all
        ? planned[0]
        : planned.find(({ name }) => name === channel);
    if (!definition) return null;
    return {
        provider: definition.name,
        caption,
        postType: definition.supportedPostTypes[0],
        ...(all ? { providers: planned.map(({ name }) => name) } : {}),
    };
}
