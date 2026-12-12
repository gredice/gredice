import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { ButtonGroup, buttonGroupItemClassName } from '@gredice/ui/ButtonGroup';
import { Chip } from '@gredice/ui/Chip';
import { Input } from '@gredice/ui/Input';
import { Add, LayoutGrid, LayoutList, Search } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import { useMemo, useRef, useState, useTransition } from 'react';
import { KnownPages } from '../../../src/KnownPages';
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

export type ProjectData = {
    items: KnowledgeItem[];
    sections: KnowledgeSection[];
    today: string;
    category?: string;
    status?: string;
};
type MutationResult =
    | { ok: true; item: KnowledgeItem }
    | { ok: false; error: string };
type ProjectWorkspaceProps = ProjectData & {
    save: (task: KnowledgeSave) => Promise<MutationResult>;
    trash: (id: string, version: number) => Promise<MutationResult>;
    refresh: () => void;
};

export function ProjectWorkspace({
    items,
    sections,
    today,
    category,
    status,
    save,
    trash,
    refresh,
}: ProjectWorkspaceProps) {
    const [board, setBoard] = useState(true);
    const [draft, setDraft] = useState<KnowledgeSave | null>(null);
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [query, setQuery] = useState('');
    const [filters, setFilters] = useState<Record<string, string>>(() => {
        const initial: Record<string, string> = {};
        if (category) initial.category = category;
        if (status && projectStatuses.some((o) => o.value === status))
            initial.status = status;
        return initial;
    });
    const dragging = useRef<KnowledgeItem | null>(null);
    const [over, setOver] = useState('');
    const writable = sections.filter((section) => section.canEdit);
    const rows = useMemo(() => projectRows(items), [items]);
    const visible = filterProjects(rows, filters, query, today);
    const owners = projectOptions(items, 'owner');
    const categories = projectOptions(items, 'category');
    const suggestedSection = writable.find(
        (section) => !filters.section || section.id === filters.section,
    );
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
            options: sections.map((s) => ({ label: s.name, value: s.id })),
        },
    ].filter((option) => option.options.length > 0);

    function createTask(status = filters.status, parent?: KnowledgeItem) {
        const section = parent?.sectionId ?? suggestedSection?.id;
        if (!section) return;
        const task = newProject(section, parent);
        if (status) task.fields.status = status;
        if (filters.owner) task.fields.owner = filters.owner;
        if (filters.category) task.fields.category = filters.category;
        task.fields.priority = projectPriorities.find(
            (p) => p.value === filters.priority,
        )?.value;
        changeDraft(task);
    }

    function changeDraft(next: KnowledgeSave | null) {
        setDraft(next);
        setError('');
        setNotice('');
    }

    function mutate(action: () => Promise<MutationResult>, message: string) {
        if (pending) return;
        setError('');
        setNotice('');
        startTransition(async () => {
            try {
                const result = await action();
                if (!result.ok) {
                    setError(result.error);
                    return;
                }
                setDraft(null);
                setNotice(message);
                refresh();
            } catch {
                setError('Promjenu nije moguće spremiti. Pokušajte ponovno.');
            }
        });
    }

    function saveStatus(item: KnowledgeItem, value: string) {
        if (
            value === item.fields.status ||
            !writable.some((s) => s.id === item.sectionId)
        )
            return;
        mutate(
            () =>
                save({
                    ...projectDraft(item),
                    fields: { ...item.fields, status: value },
                }),
            'Status je promijenjen.',
        );
    }

    function task(row: ProjectRow) {
        const { item } = row;
        const section = sections.find((s) => s.id === item.sectionId);
        return (
            <ProjectTask
                key={item.id}
                row={row}
                board={board}
                canEdit={!!section?.canEdit}
                section={sections.length > 1 ? section?.name : undefined}
                today={today}
                pending={pending}
                onEdit={() => changeDraft(projectDraft(item))}
                onAdd={() => createTask(undefined, item)}
                onStatus={(value) => saveStatus(item, value)}
                onDrag={(item) => {
                    dragging.current = item;
                    setOver('');
                }}
            />
        );
    }

    return (
        <div className="ph-no-capture @container/projects min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-semibold">Projekti</h1>
                <div className="flex flex-wrap items-center gap-2">
                    <Button href={KnownPages.Knowledge} variant="outlined">
                        Baza znanja
                    </Button>
                    {suggestedSection && (
                        <Button
                            startDecorator={<Add className="size-4" />}
                            disabled={pending}
                            onClick={() => createTask()}
                        >
                            Novi projekt
                        </Button>
                    )}
                </div>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-2 @2xl/projects:grid-cols-4 @6xl/projects:grid-cols-8">
                <div className="col-span-2">
                    <Input
                        type="search"
                        fullWidth
                        label="Pretraži projekte"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        startDecorator={<Search className="ml-3 size-4" />}
                    />
                </div>
                {filterOptions.map(({ key, label, options }) => (
                    <SelectItems
                        key={key}
                        label={label}
                        value={filters[key] ?? ''}
                        items={[{ value: '', label: 'Sve' }, ...options]}
                        onValueChange={(value) =>
                            setFilters((previous) => ({
                                ...previous,
                                [key]: value,
                            }))
                        }
                    />
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <ButtonGroup legend="Prikaz projekata">
                    <Button
                        size="sm"
                        className={buttonGroupItemClassName()}
                        variant={board ? 'solid' : 'plain'}
                        aria-pressed={board}
                        onClick={() => setBoard(true)}
                        startDecorator={<LayoutGrid className="size-4" />}
                    >
                        Ploča
                    </Button>
                    <Button
                        size="sm"
                        className={buttonGroupItemClassName()}
                        variant={!board ? 'solid' : 'plain'}
                        aria-pressed={!board}
                        onClick={() => setBoard(false)}
                        startDecorator={<LayoutList className="size-4" />}
                    >
                        Popis
                    </Button>
                </ButtonGroup>
                {(query || Object.values(filters).some(Boolean)) && (
                    <Button
                        variant="link"
                        size="sm"
                        onClick={() => {
                            setFilters({});
                            setQuery('');
                        }}
                    >
                        Očisti filtre
                    </Button>
                )}
                <span className="ml-auto text-sm tabular-nums text-muted-foreground">
                    {visible.length} / {items.length}
                </span>
            </div>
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
            {!visible.length ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                    {!items.length ? (
                        'Još nema projekata.'
                    ) : (
                        <>
                            <p>Nema zadataka koji odgovaraju odabiru.</p>
                            <Button
                                variant="link"
                                onClick={() => {
                                    setFilters({});
                                    setQuery('');
                                }}
                            >
                                Prikaži sve
                            </Button>
                        </>
                    )}
                </div>
            ) : board ? (
                <div className="grid items-start gap-3 @xl/projects:grid-cols-2 @5xl/projects:grid-cols-4">
                    {projectStatuses.map((column) => {
                        const lane = visible.filter(
                            (row) => row.status.value === column.value,
                        );
                        return (
                            <section
                                key={column.value}
                                aria-label={column.label}
                                className={cx(
                                    'min-h-28 min-w-0 rounded-xl bg-muted/50 p-2',
                                    over === column.value &&
                                        'ring-2 ring-primary',
                                )}
                                onDragOver={(event) => {
                                    if (!dragging.current) return;
                                    event.preventDefault();
                                    setOver(column.value);
                                }}
                                onDrop={(event) => {
                                    if (!dragging.current) return;
                                    event.preventDefault();
                                    saveStatus(dragging.current, column.value);
                                    dragging.current = null;
                                    setOver('');
                                }}
                            >
                                <h2 className="mb-2 flex items-center gap-2 font-medium">
                                    <Chip color={column.color}>
                                        {column.label}
                                    </Chip>
                                    <span className="text-sm tabular-nums text-muted-foreground">
                                        {lane.length}
                                    </span>
                                    {suggestedSection && (
                                        <Button
                                            type="button"
                                            className="ml-auto"
                                            size="sm"
                                            variant="plain"
                                            aria-label={`Dodaj zadatak – ${column.label}`}
                                            onClick={() =>
                                                createTask(column.value)
                                            }
                                            disabled={pending}
                                        >
                                            <Add className="size-4" />
                                        </Button>
                                    )}
                                </h2>
                                <ul className="space-y-2">{lane.map(task)}</ul>
                            </section>
                        );
                    })}
                </div>
            ) : (
                <ul aria-label="Zadaci" className="divide-y rounded-lg border">
                    {visible.map(task)}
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
                    onSubmit={(next) =>
                        mutate(() => save(next), 'Zadatak je spremljen.')
                    }
                    onCancel={() => changeDraft(null)}
                    onTrash={(id, version) =>
                        mutate(() => trash(id, version), 'Zadatak je u košu.')
                    }
                />
            )}
        </div>
    );
}
