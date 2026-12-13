import { z } from 'zod';
import {
    columnTypes,
    type KnowledgeFilterGroup,
    type KnowledgeInput,
    type KnowledgeView,
    knowledgePlanner,
    knowledgeViewSchema,
    socialPublishingFormats,
} from '../knowledge';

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
const key = label
    .min(1)
    .refine((k) => !['__proto__', 'constructor', 'prototype'].includes(k));
const name = label.trim().min(1);
const width = z.int().min(120).max(720);
const column = z.strictObject({
    key,
    name,
    type: z.enum(columnTypes),
    options: z.array(name).max(200).optional(),
    hidden: z.boolean().optional(),
    width: width.optional(),
    expression: z.string().max(1024).optional(),
    relation: key.optional(),
    targetDatabaseId: z.uuid().optional(),
    aggregate: z
        .enum(['first', 'sum', 'average', 'count', 'min', 'max'])
        .optional(),
});
export function validFilters(
    root: KnowledgeFilterGroup,
    valid: (key: string) => boolean,
) {
    const ids = new Set<string>();
    function visit(node: KnowledgeFilterGroup): boolean {
        for (const filter of node.filters ?? []) {
            if (!valid(filter.key) || ids.has(filter.id)) return false;
            ids.add(filter.id);
        }
        for (const child of node.groups ?? []) {
            if (ids.has(child.id)) return false;
            ids.add(child.id);
            if (!visit(child)) return false;
        }
        return ids.size <= 20;
    }
    return visit(root);
}
export function validPlannerView(
    view: KnowledgeView,
    planner: 'project' | 'social',
) {
    const project = planner === 'project';
    const filters = project
        ? ['status', 'scope', 'owner', 'category', 'priority']
        : ['status', 'channel', 'format', 'owner'];
    const sorts = project
        ? ['title', 'dueDate', 'priority']
        : ['title', 'plannedDate'];
    return (
        (view.type === 'board' ||
            view.type === 'list' ||
            (!project && view.type === 'calendar')) &&
        !view.groups?.length &&
        !view.chart &&
        !view.sort &&
        (!view.sorts ||
            (view.sorts.length <= 1 &&
                view.sorts.every((s) => sorts.includes(s.key)))) &&
        validFilters(view, (k) => filters.includes(k)) &&
        (!view.filters ||
            (new Set(view.filters.map((f) => f.key)).size ===
                view.filters.length &&
                view.filters.every((f) => f.operator === 'equals')))
    );
}
const database = z
    .strictObject({
        titleKey: key.optional(),
        titleWidth: width.optional(),
        columns: z.array(column).max(200),
        views: z.array(knowledgeViewSchema).min(1).max(40),
        defaultView: key.optional(),
    })
    .refine((value) => {
        const keys = new Map(value.columns.map((c) => [c.key, c]));
        const views = new Set(value.views.map((v) => v.id));
        const valid = (k: string) => k === '' || keys.has(k);
        return (
            JSON.stringify(value).length <= 250000 &&
            keys.size === value.columns.length &&
            new Set(value.columns.map((c) => normalizeKnowledge(c.name)))
                .size === keys.size &&
            (!value.titleKey || !keys.has(value.titleKey)) &&
            views.size === value.views.length &&
            (!value.defaultView || views.has(value.defaultView)) &&
            value.columns.every(
                (c) => !c.targetDatabaseId || c.type === 'relation',
            ) &&
            value.columns.every(
                (c) =>
                    c.type !== 'rollup' ||
                    (c.relation &&
                        keys.get(c.relation)?.type === 'relation' &&
                        c.aggregate),
            ) &&
            value.views.every(
                (v) =>
                    (!v.group || keys.has(v.group)) &&
                    (!v.monthGroup ||
                        keys.get(v.monthGroup)?.type === 'date') &&
                    (!v.chart?.value ||
                        ['number', 'formula', 'rollup'].includes(
                            keys.get(v.chart.value)?.type ?? '',
                        )) &&
                    (!v.date || keys.get(v.date)?.type === 'date') &&
                    (!v.endDate || keys.get(v.endDate)?.type === 'date') &&
                    (!v.sort || keys.has(v.sort)) &&
                    (!v.sorts ||
                        (new Set(v.sorts.map((s) => s.key)).size ===
                            v.sorts.length &&
                            v.sorts.every((s) => valid(s.key)))) &&
                    validFilters(v, valid) &&
                    (!v.layout ||
                        (new Set(v.layout.map((c) => c.key)).size ===
                            v.layout.length &&
                            v.layout.every((c) => keys.has(c.key)))) &&
                    v.hidden?.every((k) => keys.has(k)) !== false,
            )
        );
    });

export const knowledgePropertiesSchema = z
    .record(z.string(), z.string())
    .refine((p) => JSON.stringify(p).length <= 500000);

export const knowledgeInputSchema = z.object({
    sectionId: z.uuid(),
    title: label.trim().min(1),
    parentId: z.uuid().nullable(),
    kind: z.enum(['page', 'archive', 'project', 'social']),
    tags: labels,
    body: z.string().max(500000),
    position: z.int().min(-2147483648).max(2147483647),
    fields: z.strictObject({
        icon: z.string().trim().min(1).max(32).optional(),
        fullWidth: z.boolean().optional(),
        cover: z
            .union([
                z.enum(['sage', 'sky', 'sand', 'rose', 'violet']),
                z.uuid(),
            ])
            .optional(),
        treeOrder: z
            .string()
            .regex(/^[0-9a-f]{1,256}$/)
            .optional(),
        boardOrder: z
            .string()
            .regex(/^[0-9a-f]{1,256}$/)
            .optional(),
        database: database.optional(),
        linkedDatabaseId: z.uuid().optional(),
        planner: z.enum(['project', 'social']).optional(),
        plannerViews: z.array(knowledgeViewSchema).min(1).max(40).optional(),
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
        publishingFormat: z.enum(socialPublishingFormats).optional(),
        media: z.array(z.uuid()).max(100).optional(),
        properties: knowledgePropertiesSchema.optional(),
    }),
});
export const knowledgeSaveSchema = knowledgeInputSchema
    .extend({
        id: z.uuid().optional(),
        version: z.int().positive().optional(),
        createId: z.uuidv4().optional(),
    })
    .refine(
        (value) =>
            !value.createId ||
            (value.kind === 'page' &&
                value.id === undefined &&
                value.version === undefined),
    );

export function validateDocument(input: KnowledgeInput) {
    const check = knowledgeInputSchema.safeParse(input);
    requireKnowledge(
        check.success,
        'Provjerite naslov, poveznice, datume i duljinu sadržaja.',
    );
    const { fields, kind } = check.data;
    requireKnowledge(!fields.publishingFormat || kind === 'social');
    requireKnowledge(!fields.linkedDatabaseId || kind === 'page');
    requireKnowledge(
        (!fields.database && !fields.planner) ||
            (kind === 'archive' &&
                !fields.properties &&
                !(fields.planner && fields.database)),
        'Neispravne postavke baze podataka.',
    );
    if (fields.plannerViews) {
        const planner = knowledgePlanner(check.data);
        const views = fields.plannerViews;
        requireKnowledge(
            planner &&
                JSON.stringify(views).length <= 250000 &&
                new Set(views.map((v) => v.id)).size === views.length &&
                views.every((v) => validPlannerView(v, planner)),
            'Neispravne postavke prikaza planera.',
        );
    }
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
