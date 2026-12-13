import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { ButtonGroup, buttonGroupItemClassName } from '@gredice/ui/ButtonGroup';
import { Add, LayoutGrid, LayoutList } from '@gredice/ui/icons';
import { useMemo, useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import type { changePersonalView } from '../knowledge/personalViewActions';
import { BoardLanes } from './BoardLanes';
import type { QuickEntry } from './BoardQuickEntry';
import { compareCards, plannerOrder } from './boardModel';
import { PlannerToolbar } from './PlannerToolbar';
import { PlannerViewControls } from './PlannerViewControls';
import { ProjectForm } from './ProjectForm';
import { ProjectTask } from './ProjectTask';
import {
    filterProjects,
    newProject,
    type ProjectRow,
    projectDraft,
    projectOptions,
    projectPriorities,
    projectRows,
    projectStatuses,
} from './projectModel';
import { useBoardActions } from './useBoardActions';
import { type PlannerViews, usePlannerView } from './usePlannerView';

export type ProjectData = {
    items: KnowledgeItem[];
    sections: KnowledgeSection[];
    today: string;
    category?: string;
    status?: string;
    scoped?: boolean;
    preferenceScope?: string;
    plannerViews?: PlannerViews;
};
type MutationResult =
    | { ok: true; item: KnowledgeItem }
    | { ok: false; error: string };
type ProjectWorkspaceProps = ProjectData & {
    save: (task: KnowledgeSave) => Promise<MutationResult>;
    trash: (id: string, version: number) => Promise<MutationResult>;
    refresh: () => void;
    personalViewAction?: typeof changePersonalView;
};

export function ProjectWorkspace({
    items,
    sections,
    today,
    category,
    status,
    scoped,
    preferenceScope,
    plannerViews,
    personalViewAction,
    save,
    trash,
    refresh,
}: ProjectWorkspaceProps) {
    const [draft, setDraft] = useState<KnowledgeSave | null>(null);
    const [notice, setNotice] = useState('');
    const [query, setQuery] = useState('');
    const initialFilters = useMemo(() => {
        const initial: Record<string, string> = {};
        if (category) initial.category = category;
        if (status && projectStatuses.some((o) => o.value === status))
            initial.status = status;
        return Object.keys(initial).length ? initial : undefined;
    }, [category, status]);
    const plannerView = usePlannerView({
        planner: 'project',
        month: today.slice(0, 7),
        scope: preferenceScope,
        initialFilters,
        statuses: projectStatuses,
        plannerViews,
        save,
        personalViewAction,
    });
    const { view, filters, collapsed, update, embedded, activeSort } =
        plannerView;
    const actions = useBoardActions(
        sections,
        (task) => mutate(() => save(task), 'Zadatak je spremljen.'),
        activeSort,
    );
    const { pending, error } = actions;
    const board = view === 'board';
    const writable = sections.filter((section) => section.canEdit);
    const rows = useMemo(
        () => projectRows(items, activeSort),
        [items, activeSort],
    );
    const boardOrder = activeSort ? plannerOrder(activeSort) : compareCards;
    const visible = filterProjects(rows, filters, query, today);
    const owners = projectOptions(items, 'owner');
    const categories = projectOptions(items, 'category');
    const destinations = writable.filter(
        (section) => !filters.section || section.id === filters.section,
    );
    const suggestedSection = destinations[0];
    const filterOptions = [
        {
            key: 'scope',
            label: 'Zadaci',
            options: [
                { value: 'open', label: 'Nezavršeni' },
                { value: 'overdue', label: 'Kasne' },
                { value: 'unassigned', label: 'Nedodijeljeni' },
                { value: 'roots', label: 'Samo glavni zadaci' },
            ],
        },
        { key: 'status', label: 'Status', options: [...projectStatuses] },
        {
            key: 'priority',
            label: 'Prioritet',
            options: [...projectPriorities],
        },
        {
            key: 'category',
            label: 'Kategorija',
            options: categories.map((label) => ({ label, value: label })),
        },
        {
            key: 'owner',
            label: 'Zadužena osoba',
            options: owners.map((label) => ({ label, value: label })),
        },
        {
            key: 'section',
            label: 'Odjeljak',
            options: scoped
                ? []
                : sections.map((s) => ({ label: s.name, value: s.id })),
        },
    ].filter((option) => option.options.length > 0);

    function createTask(
        status = filters.status,
        parent?: KnowledgeItem,
        entry?: QuickEntry,
    ) {
        const section =
            parent?.sectionId ?? entry?.sectionId ?? suggestedSection?.id;
        if (!section) return;
        const task = newProject(section, parent);
        if (status) task.fields.status = status;
        if (filters.owner) task.fields.owner = filters.owner;
        if (filters.category) task.fields.category = filters.category;
        task.fields.priority = projectPriorities.find(
            (p) => p.value === filters.priority,
        )?.value;
        if (entry) actions.submit({ ...task, title: entry.title }, entry.done);
        else changeDraft(task);
    }

    function changeDraft(next: KnowledgeSave | null) {
        setDraft(next);
        actions.clearError();
        setNotice('');
    }

    async function mutate(
        action: () => Promise<MutationResult>,
        message: string,
    ) {
        setNotice('');
        const result = await action();
        if (!result.ok) return result.error;
        setDraft(null);
        setNotice(message);
        refresh();
    }

    function task(row: ProjectRow, lane?: KnowledgeItem[]) {
        const { item } = row;
        const section = sections.find((s) => s.id === item.sectionId);
        return (
            <ProjectTask
                key={item.id}
                row={row}
                lane={lane}
                actions={actions}
                section={sections.length > 1 ? section?.name : undefined}
                today={today}
                onEdit={() => changeDraft(projectDraft(item))}
                onAdd={() => createTask(undefined, item)}
            />
        );
    }

    return (
        <div className="ph-no-capture min-w-0 space-y-3">
            {!embedded && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="text-xl font-semibold">
                        Projekti
                        {scoped && (
                            <span className="text-sm font-normal text-muted-foreground">
                                {' '}
                                · {sections[0]?.name}
                            </span>
                        )}
                    </h1>
                    <Button
                        href={KnownPages.Knowledge}
                        variant="link"
                        size="sm"
                    >
                        Baza znanja
                    </Button>
                </div>
            )}
            {plannerViews && <PlannerViewControls state={plannerView} />}
            <PlannerToolbar
                searchLabel="Pretraži projekte"
                query={query}
                onQuery={setQuery}
                groups={filterOptions}
                filters={filters}
                onFilters={(next) => update({ filters: next })}
                count={`${visible.length} / ${items.length}`}
                actions={
                    <>
                        {scoped && (
                            <Button
                                href={KnownPages.Projects}
                                size="sm"
                                variant="link"
                            >
                                Svi odjeljci
                            </Button>
                        )}
                        {suggestedSection && (
                            <Button
                                startDecorator={<Add className="size-4" />}
                                size="sm"
                                className="max-md:min-h-11"
                                disabled={pending}
                                onClick={() => createTask()}
                            >
                                Novi projekt
                            </Button>
                        )}
                    </>
                }
            >
                <ButtonGroup legend="Prikaz projekata">
                    <Button
                        size="sm"
                        className={buttonGroupItemClassName()}
                        variant={board ? 'solid' : 'plain'}
                        aria-pressed={board}
                        onClick={() => update({ view: 'board' })}
                        startDecorator={<LayoutGrid className="size-4" />}
                    >
                        Ploča
                    </Button>
                    <Button
                        size="sm"
                        className={buttonGroupItemClassName()}
                        variant={!board ? 'solid' : 'plain'}
                        aria-pressed={!board}
                        onClick={() => update({ view: 'list' })}
                        startDecorator={<LayoutList className="size-4" />}
                    >
                        Popis
                    </Button>
                </ButtonGroup>
            </PlannerToolbar>
            <div
                role="status"
                className="text-sm text-muted-foreground empty:hidden"
            >
                {pending ? 'Spremanje…' : notice}
            </div>
            {error && !draft && (
                <div
                    role="alert"
                    className="text-sm text-red-700 dark:text-red-300"
                >
                    {error}
                </div>
            )}
            {!visible.length &&
            !(board && !items.length && suggestedSection) ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                    {!items.length ? (
                        'Još nema projekata.'
                    ) : (
                        <>
                            <p>Nema zadataka koji odgovaraju odabiru.</p>
                            <Button
                                variant="link"
                                onClick={() => {
                                    update({ filters: {} });
                                    setQuery('');
                                }}
                            >
                                Prikaži sve
                            </Button>
                        </>
                    )}
                </div>
            ) : board ? (
                <BoardLanes
                    noun="zadatak"
                    destinations={destinations}
                    actions={actions}
                    create={(status, entry) =>
                        createTask(status, undefined, entry)
                    }
                    collapsed={collapsed}
                    onCollapse={(next) => update({ collapsed: next })}
                    lanes={projectStatuses
                        .filter(
                            (column) =>
                                !filters.status ||
                                filters.status === column.value,
                        )
                        .map((column) => {
                            const lane = visible
                                .filter(
                                    (row) => row.status.value === column.value,
                                )
                                .sort((a, b) => boardOrder(a.item, b.item));
                            const cards = lane.map((row) => row.item);
                            return {
                                ...column,
                                items: cards,
                                content: (
                                    <ul className="space-y-2">
                                        {lane.map((row) => task(row, cards))}
                                    </ul>
                                ),
                            };
                        })}
                />
            ) : (
                <ul aria-label="Zadaci" className="divide-y rounded-lg border">
                    {visible.map((row) => task(row))}
                </ul>
            )}
            {draft && (
                <ProjectForm
                    initial={draft}
                    items={items}
                    sections={writable}
                    owners={owners}
                    categories={categories}
                    pending={pending}
                    error={error}
                    onSubmit={(next) => actions.submit(next)}
                    onCancel={() => changeDraft(null)}
                    onTrash={(id, version) =>
                        actions.run(() =>
                            mutate(
                                () => trash(id, version),
                                'Zadatak je u košu.',
                            ),
                        )
                    }
                />
            )}
        </div>
    );
}
