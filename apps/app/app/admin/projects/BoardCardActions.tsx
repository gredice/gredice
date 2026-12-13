import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import {
    ArrowDown,
    ArrowUp,
    Configuration,
    MoreHorizontal,
    Move,
} from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useId, useState } from 'react';
import { documentDraft } from '../knowledge/knowledgeModel';
import { projectPriorities } from './projectModel';
import type { BoardActions } from './useBoardActions';

export function BoardCardActions({
    item,
    status,
    lane,
    actions,
    statusControl,
    children,
}: {
    item: KnowledgeItem;
    status: string;
    lane?: KnowledgeItem[];
    actions: BoardActions;
    statusControl: ReactNode;
    children: ReactNode;
}) {
    // Capture the original version when editing starts, including across refreshes.
    const [editing, setEditing] = useState<KnowledgeItem | null>(null);
    const id = useId();
    const [expanded, setExpanded] = useState(false);
    const index = lane?.indexOf(item) ?? -1;
    const before = lane?.[index - 1];
    const after = lane?.[index + 1];
    const project = item.kind === 'project';
    const date = project ? 'dueDate' : 'plannedDate';
    const kind = project ? 'category' : 'contentType';
    const { pending } = actions;

    return (
        <>
            <div className="flex flex-wrap items-center min-w-0 max-w-full gap-1">
                {lane ? (
                    <div
                        className="relative [@media(hover:hover)]:grid [@media(hover:hover)]:size-7 [@media(hover:hover)]:place-items-center [@media(hover:hover)]:[&_select]:absolute [@media(hover:hover)]:[&_select]:inset-0 [@media(hover:hover)]:[&_select]:size-full [@media(hover:hover)]:[&_select]:cursor-pointer [@media(hover:hover)]:[&_select]:opacity-0 rounded-md hover:bg-muted focus-within:ring-2 focus-within:ring-ring"
                        title="Promijeni status"
                    >
                        <Move
                            aria-hidden
                            className="hidden size-4 text-muted-foreground [@media(hover:hover)]:block"
                        />
                        {statusControl}
                    </div>
                ) : (
                    statusControl
                )}
                <IconButton
                    title={`Radnje · ${item.title}`}
                    aria-expanded={expanded}
                    size="lg"
                    className="[@media(hover:hover)]:hidden"
                    onClick={() => setExpanded(!expanded)}
                >
                    <MoreHorizontal className="size-4" />
                </IconButton>
                <div
                    className={cx(
                        'flex flex-wrap items-center gap-0.5 transition-opacity motion-reduce:transition-none group-hover/plan:opacity-100 group-focus-within/plan:opacity-100',
                        !expanded && '[@media(hover:none)]:hidden',
                        !editing && '[@media(hover:hover)]:opacity-0',
                    )}
                >
                    {children}
                    <IconButton
                        size="xs"
                        className="[@media(hover:none)]:size-11"
                        title="Uredi svojstva"
                        aria-expanded={!!editing}
                        disabled={pending}
                        onClick={() => setEditing(editing ? null : item)}
                    >
                        <Configuration className="size-4" />
                    </IconButton>
                    {actions.manual && lane && lane.length > 1 && (
                        <span className="inline-flex">
                            <IconButton
                                size="xs"
                                className="[@media(hover:none)]:size-11"
                                title="Pomakni gore"
                                disabled={!before || pending}
                                onClick={() =>
                                    actions.move(item, status, lane, before)
                                }
                            >
                                <ArrowUp className="size-3.5" />
                            </IconButton>
                            <IconButton
                                size="xs"
                                className="[@media(hover:none)]:size-11"
                                title="Pomakni dolje"
                                disabled={!after || pending}
                                onClick={() =>
                                    actions.move(
                                        item,
                                        status,
                                        lane,
                                        after,
                                        true,
                                    )
                                }
                            >
                                <ArrowDown className="size-3.5" />
                            </IconButton>
                        </span>
                    )}
                </div>
            </div>
            {editing && (
                <form
                    className="w-full min-w-0 basis-full border-t pt-2 max-md:[&_input]:text-base"
                    aria-label={`Svojstva · ${item.title}`}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape' && !pending)
                            setEditing(null);
                    }}
                    onSubmit={(event) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        const value = (key: string) =>
                            String(form.get(key) ?? '').trim();
                        const fields = {
                            ...editing.fields,
                            owner: value('owner'),
                            [date]: value(date),
                            [kind]: value(kind),
                        };
                        if (project)
                            fields.priority = projectPriorities.find(
                                (p) => p.value === value('priority'),
                            )?.value;
                        actions.submit(
                            {
                                ...documentDraft(editing),
                                title: value('title'),
                                fields,
                            },
                            () => setEditing(null),
                        );
                    }}
                >
                    <fieldset
                        disabled={pending}
                        className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2"
                    >
                        <Input
                            label="Naziv"
                            id={`${id}-title`}
                            name="title"
                            defaultValue={editing.title}
                            maxLength={512}
                            required
                            fullWidth
                        />
                        <Input
                            label="Zadužena osoba"
                            id={`${id}-owner`}
                            name="owner"
                            defaultValue={editing.fields.owner}
                            maxLength={512}
                            fullWidth
                        />
                        <Input
                            type="date"
                            label={project ? 'Rok' : 'Planirani datum'}
                            id={`${id}-date`}
                            name={date}
                            defaultValue={editing.fields[date]}
                            fullWidth
                        />
                        <Input
                            label={project ? 'Kategorija' : 'Vrsta sadržaja'}
                            id={`${id}-kind`}
                            name={kind}
                            defaultValue={editing.fields[kind]}
                            maxLength={512}
                            fullWidth
                        />
                        {project && (
                            <SelectItems
                                label="Prioritet"
                                name="priority"
                                defaultValue={editing.fields.priority ?? ''}
                                items={[
                                    { value: '', label: 'Nije postavljen' },
                                    ...projectPriorities,
                                ]}
                            />
                        )}
                        <div className="col-span-full flex flex-wrap justify-end gap-1">
                            <Button
                                size="sm"
                                type="button"
                                variant="plain"
                                onClick={() => setEditing(null)}
                            >
                                Odustani
                            </Button>
                            <Button size="sm" type="submit">
                                Spremi svojstva
                            </Button>
                        </div>
                    </fieldset>
                </form>
            )}
        </>
    );
}
