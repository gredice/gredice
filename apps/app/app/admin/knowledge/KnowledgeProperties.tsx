import type { KnowledgeItem } from '@gredice/storage/knowledge';
import type { ReactNode } from 'react';
import {
    projectIssueUrl,
    projectPriorities,
    projectStatus,
} from '../projects/projectModel';
import {
    plannerDateLabel,
    plannerStatus,
} from '../social-planner/socialPlannerModel';
import { fileUrl } from './knowledgeModel';

function properties(entries: [string, ReactNode][]) {
    return (
        <dl className="divide-y border-y">
            {entries.map(([name, value]) => (
                <div
                    key={name}
                    className="grid gap-1 py-2 text-sm @lg/wiki:grid-cols-[12rem_minmax(0,1fr)]"
                >
                    <dt className="font-medium [overflow-wrap:anywhere]">
                        {name}
                    </dt>
                    <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {value || '—'}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export function KnowledgeProperties({ item }: { item: KnowledgeItem }) {
    const { fields, kind } = item;
    const original =
        fields.properties && properties(Object.entries(fields.properties));
    if (kind !== 'project' && kind !== 'social') return original ?? null;
    const project = kind === 'project';
    const url = projectIssueUrl(project ? fields.issueUrl : fields.postUrl);
    const entries: [string, ReactNode][] = [
        [
            'Status',
            project
                ? projectStatus(fields.status).label
                : plannerStatus(item).label,
        ],
        ['Zadužena osoba', fields.owner],
    ];
    if (project) {
        entries.push(
            ['Kategorija', fields.category],
            [
                'Prioritet',
                projectPriorities.find((p) => p.value === fields.priority)
                    ?.label,
            ],
            ['Početak', plannerDateLabel(fields.startDate)],
            ['Rok', plannerDateLabel(fields.dueDate)],
        );
    } else {
        entries.push(
            ['Datum objave', plannerDateLabel(fields.plannedDate)],
            ['Kanali', fields.channels?.join(', ')],
            ['Vrsta sadržaja', fields.contentType],
            ['Tekst objave', fields.caption],
        );
        if (fields.media?.length)
            entries.push([
                'Prilozi',
                <ol key="media">
                    {fields.media.map((id, index) => (
                        <li key={id}>
                            <a className="underline" href={fileUrl(id)}>
                                Prilog {index + 1}
                            </a>
                        </li>
                    ))}
                </ol>,
            ]);
    }
    if (url)
        entries.push([
            project ? 'Poveznica na zadatak' : 'Poveznica na objavu',
            <a key="link" href={url} rel="noreferrer" className="underline">
                {url}
            </a>,
        ]);
    return (
        <>
            {properties(entries)}
            {original && (
                <details>
                    <summary className="cursor-pointer text-sm font-medium">
                        Izvorni podaci iz Notiona pri uvozu
                    </summary>
                    {original}
                </details>
            )}
        </>
    );
}
