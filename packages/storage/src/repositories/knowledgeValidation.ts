import { z } from 'zod';
import type { KnowledgeInput } from '../knowledge';

export class KnowledgeError extends Error {}
export const defaultKnowledgeSection = '3349e0ab-0c71-42ec-a20a-88b1785ca14a';
export const defaultSection = {
    id: defaultKnowledgeSection,
    name: 'Gredice',
    restricted: false,
    ownerId: null,
};

export function requireKnowledge(
    condition: unknown,
    message = 'Neispravni podaci.',
): asserts condition {
    if (!condition) throw new KnowledgeError(message);
}
export function normalizeKnowledge(text: string) {
    return text
        .toLocaleLowerCase('hr')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replaceAll('đ', 'd');
}

const date = z.union([z.literal(''), z.iso.date()]);
const url = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(2048)]);
const label = z.string().max(512);
const labels = z.array(z.string().max(150)).max(100);

export const knowledgeInputSchema = z.object({
    sectionId: z.uuid(),
    title: label.trim().min(1),
    parentId: z.uuid().nullable(),
    kind: z.enum(['page', 'archive', 'project', 'social']),
    tags: labels,
    body: z.string().max(500000),
    position: z.int().min(-2147483648).max(2147483647),
    fields: z.strictObject({
        status: z.string().max(30).optional(),
        category: label.optional(),
        owner: label.optional(),
        priority: z.enum(['low', 'medium', 'high']).optional(),
        startDate: date.optional(),
        dueDate: date.optional(),
        issueUrl: url.optional(),
        plannedDate: date.optional(),
        postUrl: url.optional(),
        caption: z.string().max(40000).optional(),
        contentType: label.optional(),
        channels: labels.optional(),
        media: z.array(z.uuid()).max(100).optional(),
        properties: z
            .record(z.string(), z.string())
            .refine((p) => JSON.stringify(p).length <= 500000)
            .optional(),
    }),
});
export const knowledgeSaveSchema = knowledgeInputSchema.extend({
    id: z.uuid().optional(),
    version: z.int().positive().optional(),
});

export function validateDocument(input: KnowledgeInput) {
    const check = knowledgeInputSchema.safeParse(input);
    requireKnowledge(
        check.success,
        'Provjerite naslov, poveznice, datume i duljinu sadržaja.',
    );
    const { fields, kind } = check.data;
    if (kind === 'project') {
        requireKnowledge(
            ['idea', 'todo', 'in-progress', 'done'].includes(
                fields.status ?? '',
            ),
            'Nepoznat status zadatka.',
        );
        requireKnowledge(
            !fields.startDate ||
                !fields.dueDate ||
                fields.startDate <= fields.dueDate,
            'Rok ne može biti prije početka.',
        );
    }
    if (kind === 'social')
        requireKnowledge(
            ['idea', 'draft', 'review', 'published'].includes(
                fields.status ?? '',
            ),
            'Nepoznat status objave.',
        );
    return check.data;
}
export function knowledgeSearchText(item: KnowledgeInput) {
    return normalizeKnowledge(
        [item.title, ...item.tags, item.body, JSON.stringify(item.fields)].join(
            ' ',
        ),
    );
}
