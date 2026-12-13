import { z } from 'zod';

// Client-safe types shared with the one-time Notion importer.
export type KnowledgeKind = 'page' | 'archive' | 'project' | 'social';
export const socialPublishingFormats = ['feed', 'story', 'both'] as const;
export const columnTypes = [
    'text',
    'number',
    'date',
    'checkbox',
    'select',
    'multi',
    'person',
    'url',
    'relation',
    'formula',
    'rollup',
] as const;
export type KnowledgeColumn = {
    // Keys remain stable across property renames, including original CSV names.
    key: string;
    name: string;
    type: (typeof columnTypes)[number];
    options?: string[];
    hidden?: boolean;
    width?: number;
    expression?: string;
    relation?: string;
    targetDatabaseId?: string;
    aggregate?: 'first' | 'sum' | 'average' | 'count' | 'min' | 'max';
};
export const viewTypes = [
    'table',
    'board',
    'calendar',
    'list',
    'gallery',
    'timeline',
    'chart',
] as const;
export const filterOperators = [
    'contains',
    'equals',
    'not',
    'empty',
    'filled',
    'before',
    'after',
    'has',
    'hasNot',
    'today',
    'thisWeek',
    'overdue',
    'next30',
] as const;
export type KnowledgeFilter = {
    id: string;
    key: string;
    operator: (typeof filterOperators)[number];
    value: string;
};
export type KnowledgeFilterGroup = {
    id: string;
    combine?: 'and' | 'or';
    filters?: KnowledgeFilter[];
    groups?: KnowledgeFilterGroup[];
};
export type KnowledgeSort = { key: string; descending?: boolean };
export type KnowledgeView = KnowledgeFilterGroup & {
    name: string;
    type: (typeof viewTypes)[number];
    group?: string;
    monthGroup?: string;
    chart?: z.infer<typeof chartSchema>;
    date?: string;
    endDate?: string;
    sorts?: KnowledgeSort[];
    // Existing views keep their single ordering until it is edited.
    sort?: string;
    descending?: boolean;
    hidden?: string[];
    layout?: { key: string; width?: number }[];
    titleWidth?: number;
};
export type KnowledgeRelation = {
    id: string;
    parentId?: string | null;
    title: string;
    columns?: KnowledgeColumn[];
    isRecord?: boolean;
    properties?: Record<string, string>;
};
export type KnowledgeDatabase = {
    titleKey?: string;
    titleWidth?: number;
    columns: KnowledgeColumn[];
    views: KnowledgeView[];
    defaultView?: string;
};
export type KnowledgeFields = {
    icon?: string;
    cover?: string;
    fullWidth?: boolean;
    treeOrder?: string;
    boardOrder?: string;
    database?: KnowledgeDatabase;
    linkedDatabaseId?: string;
    planner?: 'project' | 'social';
    plannerViews?: KnowledgeView[];
    caption?: string;
    status?: string;
    owner?: string;
    category?: string;
    priority?: 'low' | 'medium' | 'high';
    startDate?: string;
    dueDate?: string;
    issueUrl?: string;
    channels?: string[];
    publishingFormat?: (typeof socialPublishingFormats)[number];
    plannedDate?: string;
    postUrl?: string;
    contentType?: string;
    media?: string[];
    properties?: Record<string, string>;
};

export type KnowledgeInput = {
    sectionId: string;
    kind: KnowledgeKind;
    title: string;
    body: string;
    fields: KnowledgeFields;
    tags: string[];
    parentId: string | null;
    position: number;
};

export type KnowledgeItem = KnowledgeInput & {
    id: string;
    version: number;
    updatedAt: Date;
    updatedBy: string;
    trashedAt: Date | null;
};

export type KnowledgeSave = KnowledgeInput & {
    id?: string;
    version?: number;
    /** A local page's stable route before the first successful save. */
    createId?: string;
};

// Older imports have no explicit database metadata. Recognize only the
// importer-generated landing pages, never an arbitrary link in a document.
export function knowledgePlanner(item: KnowledgeInput) {
    if (item.kind !== 'archive' || item.fields.properties) return;
    if (item.fields.planner) return item.fields.planner;
    if (item.fields.database) return;
    if (item.body === '[Projekti](/admin/projects)') return 'project';
    if (item.body === '[Planer objava](/admin/social-planner)') return 'social';
}
export function knowledgeTitleKey(properties: Record<string, string>) {
    return ['Name', 'Naziv', 'Asset name', 'Title'].find((key) =>
        Object.hasOwn(properties, key),
    );
}
export type KnowledgeSection = {
    id: string;
    name: string;
    canEdit: boolean;
    canManage: boolean;
    restricted: boolean;
};
export type KnowledgeAttachment = {
    id: string;
    sectionId: string;
    name: string;
    mime: string;
    size: number;
    hash: string;
};

// Keep the importer and client calendar on the same day and locale rules.
const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

export function knowledgeDay(value: string) {
    const english = /^([a-z]+) (\d{1,2}), (\d{4})$/i.exec(value);
    const croatian = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\.?$/.exec(value);
    const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    if (english) {
        const month = months.indexOf(english[1]) + 1;
        value = [
            english[3],
            String(month).padStart(2, '0'),
            english[2].padStart(2, '0'),
        ].join('-');
    } else if (us) {
        value = [us[3], us[1].padStart(2, '0'), us[2].padStart(2, '0')].join(
            '-',
        );
    } else if (croatian) {
        value = [
            croatian[3],
            croatian[2].padStart(2, '0'),
            croatian[1].padStart(2, '0'),
        ].join('-');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const parsed = new Date(value);
    if (
        Number.isFinite(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
    )
        return value;
}

// The same bounded parser validates private browser drafts and shared views.
const label = z.string().max(512);
const key = label
    .min(1)
    .refine((k) => !['__proto__', 'constructor', 'prototype'].includes(k));
const width = z.int().min(120).max(720);
// Bound depth at the parser rather than traversing arbitrary user input.
const group = z.strictObject({
    id: key,
    combine: z.enum(['and', 'or']).optional(),
    filters: z
        .array(
            z.strictObject({
                id: key,
                key: label,
                operator: z.enum(filterOperators),
                value: z.string().max(2048),
            }),
        )
        .max(20)
        .optional(),
});
const nested = group.extend({ groups: z.array(group).max(20).optional() });
const chartSchema = z.strictObject({
    type: z.enum(['bar', 'line', 'donut']),
    aggregate: z.enum(['count', 'sum', 'average', 'min', 'max']),
    value: key.optional(),
    interval: z.enum(['day', 'month', 'year']).optional(),
    cumulative: z.boolean().optional(),
    descending: z.boolean().optional(),
    color: z.enum(['red', 'auto']).optional(),
    currency: z.literal('EUR').optional(),
});
export const knowledgeViewSchema = group.extend({
    name: label.trim().min(1),
    type: z.enum(viewTypes),
    group: key.optional(),
    monthGroup: key.optional(),
    chart: chartSchema.optional(),
    date: key.optional(),
    endDate: key.optional(),
    groups: z.array(nested).max(20).optional(),
    sorts: z
        .array(
            z.strictObject({ key: label, descending: z.boolean().optional() }),
        )
        .max(10)
        .optional(),
    sort: label.optional(),
    descending: z.boolean().optional(),
    hidden: z.array(key).max(200).optional(),
    layout: z
        .array(z.strictObject({ key, width: width.optional() }))
        .max(200)
        .optional(),
    titleWidth: width.optional(),
});
