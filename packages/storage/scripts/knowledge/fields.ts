import { z } from 'zod';
import type { KnowledgeFields, KnowledgeKind } from '../../src/knowledge';

const idPattern = /^[a-f\d]{32}$/i;
export const notionId = z
    .string()
    .transform((s) => s.replaceAll('-', '').toLowerCase())
    .pipe(z.string().regex(idPattern));

// Database IDs, never titles, select a workflow. Most tables are archives.
export const importMapping = z.strictObject({
    databases: z
        .record(
            notionId,
            z.strictObject({
                kind: z
                    .enum(['project', 'social', 'archive'])
                    .default('archive'),
                titleColumn: z.string().min(1).optional(),
                rowIds: z
                    .record(z.string().regex(/^[1-9]\d*$/), notionId)
                    .default({}),
            }),
        )
        .default({}),
    views: z.record(notionId, notionId).default({}),
});
export type ImportMapping = z.output<typeof importMapping>;

export class TransferProblem extends Error {
    constructor(
        message: string,
        readonly source?: string,
        readonly row?: number,
    ) {
        super(message);
    }
}

export function findId(value: string) {
    // Notion uses e.g. "Task (Projects/Task%20<page-id>.csv)" in relations.
    // The final digit of the encoded space is otherwise read as part of the ID.
    try {
        value = decodeURIComponent(value);
    } catch {
        // Literal percentages are also valid in a title.
    }
    return value
        .match(
            /(?:^|[^a-f\d])([a-f\d]{8}-?[a-f\d]{4}-?[a-f\d]{4}-?[a-f\d]{4}-?[a-f\d]{12})(?=$|[^a-f\d])/i,
        )?.[1]
        ?.replaceAll('-', '')
        .toLowerCase();
}

const projectStates = new Map([
    ['Idea', 'idea'],
    ['Not started', 'todo'],
    ['In progress', 'in-progress'],
    ['Done', 'done'],
]);
const socialStates = new Map([
    ['Post Idea', 'idea'],
    ['Draft', 'draft'],
    ['Ready for Review', 'review'],
    ['Published', 'published'],
]);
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

function isoDay(value: string) {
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

export function recordFields(
    kind: KnowledgeKind,
    properties: Record<string, string>,
    warn: (issue: string) => void,
): KnowledgeFields {
    const value = (key: string) => properties[key]?.trim();
    const date = (key: string) => {
        if (!value(key)) return;
        const day = isoDay(value(key));
        if (!day) warn('unrecognized-date');
        return day;
    };
    const external = (key: string) => {
        const url = value(key);
        if (!url) return;
        if (
            URL.canParse(url) &&
            ['http:', 'https:'].includes(new URL(url).protocol)
        )
            return url;
        warn('unrecognized-url');
    };
    const status = (states: Map<string, string>) => {
        const state = states.get(value('Status'));
        if (!state) warn('unrecognized-status');
        return state ?? 'idea';
    };
    if (kind === 'project') {
        const priority = value('Priority')?.toLowerCase();
        if (priority && !['high', 'medium', 'low'].includes(priority))
            warn('unrecognized-priority');
        return {
            properties,
            status: status(projectStates),
            owner: value('Assignee') || undefined,
            priority:
                priority === 'high' ||
                priority === 'medium' ||
                priority === 'low'
                    ? priority
                    : undefined,
            category: value('Kategorija') || undefined,
            startDate: date('Start date'),
            dueDate: date('End date'),
            issueUrl: external('GH Issue'),
        };
    }
    if (kind === 'social')
        return {
            properties,
            status: status(socialStates),
            owner: value('Owner') || undefined,
            channels: [
                ...new Set(
                    (value('Platform') ?? '')
                        .split(',')
                        .map((p) => p.trim())
                        .filter(Boolean),
                ),
            ],
            plannedDate: date('Post date'),
            postUrl: external('Post URL'),
            contentType: value('Content type') || undefined,
        };
    return { properties };
}
