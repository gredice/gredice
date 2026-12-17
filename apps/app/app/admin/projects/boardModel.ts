import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeSection,
    KnowledgeSort,
} from '@gredice/storage/knowledge';
import { documentDraft } from '../knowledge/knowledgeModel';

type PlannerData = {
    items: KnowledgeItem[];
    sections: KnowledgeSection[];
    files: KnowledgeAttachment[];
};

// Scope on the server so even clearing every local filter cannot reveal
// another section's content, files or property suggestions.
export function scopePlanner(
    data: PlannerData,
    section: string | string[] | undefined,
) {
    if (section === undefined) return data;
    const match = data.sections.find((s) => s.id === section);
    if (!match) return null;
    return {
        sections: [match],
        items: data.items.filter((item) => item.sectionId === match.id),
        files: data.files.filter((file) => file.sectionId === match.id),
    };
}

// Keep the document tree's integer position and the calendar's dates intact.
// The stable suffix breaks ties between imported rows or simultaneous moves.
function boardKey(item: KnowledgeItem) {
    const position =
        item.kind === 'social'
            ? 99999999 -
              Number(item.fields.plannedDate?.replaceAll('-', '') || 0)
            : item.position + 2147483648;
    const rank =
        item.fields.boardOrder ?? position.toString(16).padStart(8, '0');
    // Keep an unrelated card's ID out of the key when moving across sections.
    let hash = 0;
    for (const char of item.id)
        hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    return `${rank}${hash.toString(16).padStart(8, '0')}8`;
}

export function compareCards(a: KnowledgeItem, b: KnowledgeItem) {
    const left = boardKey(a);
    const right = boardKey(b);
    return left < right ? -1 : left > right ? 1 : a.id.localeCompare(b.id);
}

const titles = new Intl.Collator('hr', { numeric: true, sensitivity: 'base' });
const priorities = { low: 1, medium: 2, high: 3 };

// Equal values keep their source order. Unassigned priorities and dates stay
// at the end in both directions.
type SortableCard = Pick<KnowledgeItem, 'title' | 'fields'>;
export function plannerOrder({ key, descending }: KnowledgeSort) {
    const direction = descending ? -1 : 1;
    function value({ fields }: SortableCard) {
        if (key === 'priority')
            return fields.priority && priorities[fields.priority];
        if (key === 'dueDate' || key === 'plannedDate') return fields[key];
    }
    return (a: SortableCard, b: SortableCard) => {
        if (key === 'title')
            return direction * titles.compare(a.title, b.title);
        const left = value(a);
        const right = value(b);
        if (!left || !right) return Number(!left) - Number(!right);
        return direction * (left < right ? -1 : left > right ? 1 : 0);
    };
}

// A hexadecimal fraction between adjacent keys. Extending the common prefix
// lets us keep inserting between two cards while only writing the moved one.
function between(previous?: KnowledgeItem, next?: KnowledgeItem) {
    const lower = previous && boardKey(previous);
    let upper = next && boardKey(next);
    let prefix = '';
    for (let i = 0; i < 256; i++) {
        const lo = Number.parseInt(lower?.[i] ?? '0', 16);
        const hi = upper ? Number.parseInt(upper[i] ?? '0', 16) : 16;
        if (hi - lo > 1) return prefix + Math.floor((hi + lo) / 2).toString(16);
        prefix += lo.toString(16);
        if (hi > lo) upper = undefined;
    }
    throw new Error('Nije moguće promijeniti redoslijed kartica.');
}

export function cardOrder(
    item: KnowledgeItem,
    sameLane: boolean,
    lane: KnowledgeItem[],
    target?: KnowledgeItem,
    after = false,
) {
    if (target?.id === item.id) return;
    const others = lane.filter((card) => card.id !== item.id);
    const at = target
        ? others.findIndex((card) => card.id === target.id)
        : others.length;
    if (at < 0) return;
    const index = at + (target && after ? 1 : 0);
    if (lane[index]?.id === item.id && sameLane) return;
    return between(others[index - 1], others[index]);
}

export function moveCard(
    item: KnowledgeItem,
    status: string,
    lane?: KnowledgeItem[],
    target?: KnowledgeItem,
    after = false,
) {
    // Sorted boards only change status. Keep the saved manual rank for when
    // the sort is cleared, including on cross-lane drops.
    if (!lane) {
        if (item.fields.status === status) return;
        return {
            ...documentDraft(item),
            fields: { ...item.fields, status },
        };
    }
    const boardOrder = cardOrder(
        item,
        status === item.fields.status,
        lane,
        target,
        after,
    );
    if (!boardOrder) return;
    return {
        ...documentDraft(item),
        fields: { ...item.fields, status, boardOrder },
    };
}
