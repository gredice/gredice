import { type KnowledgeView, viewTypes } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import {
    Calendar,
    Configuration,
    Copy,
    Dashboard,
    Delete,
    Down,
    Graph,
    History,
    LayoutGrid,
    LayoutList,
    ListTodo,
    Lock,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { cx } from '@gredice/ui/utils';
import { viewLabels } from './databaseModel';

const icons = {
    table: LayoutList,
    list: ListTodo,
    board: Dashboard,
    calendar: Calendar,
    gallery: LayoutGrid,
    timeline: History,
    chart: Graph,
};

export function DatabaseViewTabs({
    view,
    views,
    personal,
    types = viewTypes,
    canEdit,
    pending,
    select,
    create,
    settings,
    remove,
    copyLink,
    pinView,
    pinned,
    canDelete,
}: {
    view: KnowledgeView;
    views: KnowledgeView[];
    personal: ReadonlyMap<string, KnowledgeView>;
    types?: readonly KnowledgeView['type'][];
    canEdit: boolean;
    pending: boolean;
    select: (id: string) => void;
    create: (type: KnowledgeView['type'], source?: KnowledgeView) => void;
    settings: () => void;
    remove: () => void;
    copyLink?: () => void;
    pinView?: () => void;
    pinned: boolean;
    canDelete: boolean;
}) {
    const saved = views.some((item) => item.id === view.id);
    return (
        <nav
            aria-label="Prikazi baze"
            className="flex min-w-0 max-w-full items-end gap-1 overflow-x-auto"
        >
            {(saved ? views : [...views, view]).map((item) => {
                const active = item.id === view.id;
                const label = active ? view : item;
                const privateView = personal.get(item.id) === item;
                const Icon = icons[label.type];
                return (
                    <div
                        key={item.id}
                        className={cx(
                            'flex shrink-0 items-center border-b-2 pb-1',
                            active
                                ? 'border-foreground'
                                : 'border-transparent text-muted-foreground',
                        )}
                    >
                        <Button
                            size="sm"
                            variant="plain"
                            aria-pressed={active}
                            disabled={pending}
                            startDecorator={
                                <Icon className="size-4 shrink-0" aria-hidden />
                            }
                            className="max-w-52 gap-1.5 px-2 text-current"
                            title={
                                privateView
                                    ? `${label.name} · Samo za mene`
                                    : label.name
                            }
                            onClick={() =>
                                active ? settings() : select(item.id)
                            }
                        >
                            <span className="truncate">
                                {label.name || viewLabels[label.type]}
                            </span>
                            {privateView && (
                                <Lock
                                    className="size-3 shrink-0"
                                    aria-label="Samo za mene"
                                />
                            )}
                        </Button>
                        {active && (
                            <DropdownMenu>
                                <DropdownMenuTrigger
                                    aria-label="Izbornik prikaza"
                                    className="grid size-7 place-items-center rounded hover:bg-muted"
                                >
                                    <Down className="size-4" />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="start"
                                    className="ph-no-capture min-w-44"
                                >
                                    <DropdownMenuItem
                                        startDecorator={
                                            <Configuration className="size-4" />
                                        }
                                        onSelect={settings}
                                    >
                                        Postavke prikaza
                                    </DropdownMenuItem>
                                    {copyLink && (
                                        <DropdownMenuItem
                                            startDecorator={
                                                <Copy className="size-4" />
                                            }
                                            onSelect={copyLink}
                                        >
                                            Kopiraj poveznicu prikaza
                                        </DropdownMenuItem>
                                    )}
                                    {pinView && (
                                        <DropdownMenuItem onSelect={pinView}>
                                            {pinned
                                                ? 'Otpusti prikaz u bloku'
                                                : 'Prikvači prikaz u ovom bloku'}
                                        </DropdownMenuItem>
                                    )}
                                    {views.length < 40 && (
                                        <DropdownMenuItem
                                            disabled={pending}
                                            startDecorator={
                                                <Copy className="size-4" />
                                            }
                                            onSelect={() =>
                                                create(label.type, label)
                                            }
                                        >
                                            Dupliciraj prikaz
                                        </DropdownMenuItem>
                                    )}
                                    {canEdit && saved && canDelete && (
                                        <DropdownMenuItem
                                            disabled={pending}
                                            startDecorator={
                                                <Delete className="size-4" />
                                            }
                                            onSelect={remove}
                                        >
                                            Ukloni prikaz
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                );
            })}
            {views.length < 40 && (
                <select
                    value=""
                    aria-label="Novi prikaz"
                    disabled={pending}
                    className="mb-1 h-8 w-20 shrink-0 rounded-md bg-transparent px-1 text-xs text-muted-foreground hover:bg-muted"
                    onChange={(event) => {
                        const type = types.find(
                            (value) => value === event.target.value,
                        );
                        if (type) create(type);
                    }}
                >
                    <option value="" disabled>
                        + Prikaz
                    </option>
                    {types.map((type) => (
                        <option key={type} value={type}>
                            {viewLabels[type]}
                        </option>
                    ))}
                </select>
            )}
        </nav>
    );
}
