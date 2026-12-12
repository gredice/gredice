import type { KnowledgeItem, KnowledgeSave } from '@gredice/storage/knowledge';
import { documentDraft } from './knowledgeModel';

export const mergeLabels = {
    title: 'Naslov',
    body: 'Sadržaj',
    tags: 'Oznake',
    location: 'Nadređena stranica i položaj',
    fields: 'Svojstva i izgled',
};
export type MergePart = keyof typeof mergeLabels;
export type MergeChoices = Partial<Record<MergePart, 'mine' | 'latest'>>;

function changeRange(original: string[], next: string[]) {
    let start = 0;
    while (start < original.length && original[start] === next[start]) start++;
    let end = original.length;
    let last = next.length;
    while (
        end > start &&
        last > start &&
        original[end - 1] === next[last - 1]
    ) {
        end--;
        last--;
    }
    return { start, end, replacement: next.slice(start, last) };
}

// Keep the original Markdown bytes. Blank lines inside fenced code, lists,
// quoted paragraphs, HTML or references do not reliably mark independent
// blocks. Request review for those and for ambiguous moves or duplicates.
function mergeParagraphs(
    original: string,
    mine: string,
    latest: string,
    choice: MergeChoices['body'],
) {
    const inputs = [original, mine, latest];
    const complex =
        /\r|^ {0,3}(?:`{3,}|~{3,}|>|[-+*]\s|\d+[.)]\s|\[.+?\]:)|^(?: {4}|\t)|<\/?[a-z!]|\n[ \t]+\n/im;
    if (inputs.some((text) => !text || complex.test(text))) return;
    const blocks = inputs.map((text) => text.split('\n\n'));
    const [base, a, b] = blocks;
    const existing = new Set(base);
    if (
        existing.size !== base.length ||
        blocks.some((parts) => parts.some((p) => !p.trim()))
    )
        return;
    if (a.length === base.length && b.length === base.length) {
        const result = [];
        const overlaps = [];
        for (let i = 0; i < base.length; i++) {
            // A moved paragraph must not be confused with a deletion followed by a rewrite.
            if (
                (a[i] !== base[i] && existing.has(a[i])) ||
                (b[i] !== base[i] && existing.has(b[i]))
            )
                return;
            if (a[i] !== base[i] && b[i] !== base[i] && a[i] !== b[i]) {
                overlaps.push(i + 1);
                result.push(choice === 'latest' ? b[i] : a[i]);
            } else result.push(a[i] === base[i] ? b[i] : a[i]);
        }
        return { body: result.join('\n\n'), overlaps };
    }
    const [left, right] = [changeRange(base, a), changeRange(base, b)].sort(
        (x, y) => x.start - y.start,
    );
    if (
        left.end > right.start ||
        left.start === right.start ||
        [left, right].some((range) =>
            range.replacement.some((p) => existing.has(p)),
        )
    )
        return;
    return {
        body: [
            ...base.slice(0, left.start),
            ...left.replacement,
            ...base.slice(left.end, right.start),
            ...right.replacement,
            ...base.slice(right.end),
        ].join('\n\n'),
        overlaps: [],
    };
}

function location(value: KnowledgeSave) {
    return {
        parentId: value.parentId,
        position: value.position,
        treeOrder: value.fields.treeOrder,
    };
}
function properties(value: KnowledgeSave) {
    const { treeOrder: _, ...fields } = value.fields;
    return fields;
}
function equal(a: unknown, b: unknown) {
    return a === b || JSON.stringify(a) === JSON.stringify(b);
}

// The candidate is never saved automatically. The caller must explicitly
// accept it and the subsequent save still checks the server's latest version.
export function mergeKnowledge(
    base: KnowledgeItem,
    mine: KnowledgeSave,
    latest: KnowledgeItem,
    choices: MergeChoices = {},
) {
    if (
        base.trashedAt ||
        latest.trashedAt ||
        base.version !== mine.version ||
        latest.version <= base.version ||
        [mine, latest].some(
            (item) =>
                item.id !== base.id ||
                item.sectionId !== base.sectionId ||
                item.kind !== base.kind,
        )
    )
        return;
    const conflicts: MergePart[] = [];
    function pick<T>(part: MergePart, original: T, draft: T, remote: T): T {
        if (equal(original, draft)) return remote;
        if (equal(original, remote) || equal(draft, remote)) return draft;
        conflicts.push(part);
        return choices[part] === 'latest' ? remote : draft;
    }
    const combined =
        mine.body !== base.body &&
        latest.body !== base.body &&
        mine.body !== latest.body
            ? mergeParagraphs(base.body, mine.body, latest.body, choices.body)
            : undefined;
    if (combined?.overlaps.length) conflicts.push('body');
    const body =
        combined?.body ?? pick('body', base.body, mine.body, latest.body);
    const title = pick('title', base.title, mine.title, latest.title);
    const tags = pick('tags', base.tags, mine.tags, latest.tags);
    const { parentId, position, treeOrder } = pick(
        'location',
        location(base),
        location(mine),
        location(latest),
    );
    const fields = pick(
        'fields',
        properties(base),
        properties(mine),
        properties(latest),
    );
    const candidate: KnowledgeSave = {
        ...documentDraft(latest),
        title,
        body,
        tags,
        parentId,
        position,
        fields: { ...fields, ...(treeOrder ? { treeOrder } : {}) },
    };
    return {
        candidate,
        conflicts,
        overlaps: combined?.overlaps ?? [],
        ready:
            conflicts.every((part) => !!choices[part]) &&
            !!title.trim() &&
            body.length <= 500000,
        showLocation: !equal(location(mine), location(latest)),
        showFields: !equal(properties(mine), properties(latest)),
    };
}
