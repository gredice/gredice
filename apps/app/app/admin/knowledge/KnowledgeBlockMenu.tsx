import {
    Add,
    ArrowDown,
    ArrowUp,
    Book,
    Code,
    Comment,
    Copy,
    Delete,
    Hash,
    LayoutGrid,
    LayoutList,
    Link,
    ListTodo,
    Paperclip,
    Remove,
    Tally3,
    Text,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useEffect, useRef, useState } from 'react';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import type { Block } from './knowledgeBlocks';
import type { Summary } from './knowledgeModel';

const actions = [
    {
        id: 'unwrap',
        label: 'Ukloni raspored stupaca',
        icon: LayoutList,
        search: 'remove columns stupci stupca',
    },
    {
        id: 'duplicate',
        label: 'Dupliciraj blok',
        icon: Copy,
        search: 'duplicate ctrl d',
    },
    { id: 'up', label: 'Pomakni gore', icon: ArrowUp, search: 'move up' },
    {
        id: 'down',
        label: 'Pomakni dolje',
        icon: ArrowDown,
        search: 'move down',
    },
    {
        id: 'delete',
        label: 'Izbriši blok',
        icon: Delete,
        search: 'delete remove',
    },
] as const;
const columns = [
    {
        id: 'twoColumns',
        label: '2 stupca',
        icon: LayoutGrid,
        search: 'two columns dva stupci',
    },
    {
        id: 'threeColumns',
        label: '3 stupca',
        icon: LayoutGrid,
        search: 'three columns tri stupci',
    },
] as const;
const formats = [
    {
        id: 'paragraph',
        label: 'Tekst',
        icon: Text,
        search: 'text paragraph odlomak',
    },
    { id: 'h1', label: 'Naslov 1', icon: Hash, search: 'h1 heading 1' },
    { id: 'h2', label: 'Naslov 2', icon: Hash, search: 'h2 heading 2' },
    { id: 'h3', label: 'Naslov 3', icon: Hash, search: 'h3 heading 3' },
    {
        id: 'bullet',
        label: 'Popis s oznakama',
        icon: LayoutList,
        search: 'list bullet',
    },
    {
        id: 'number',
        label: 'Numerirani popis',
        icon: Tally3,
        search: 'numbered list',
    },
    {
        id: 'check',
        label: 'Kontrolni popis',
        icon: ListTodo,
        search: 'todo checklist zadaci',
    },
    { id: 'quote', label: 'Citat', icon: Comment, search: 'quote' },
] as const;
const inserts = [
    { id: 'table', label: 'Tablica', icon: LayoutGrid, search: 'table' },
    { id: 'link', label: 'Poveznica', icon: Link, search: 'link url' },
    {
        id: 'database',
        label: 'Ugradi bazu podataka',
        icon: LayoutGrid,
        search: 'database view embed ploča',
    },
    {
        id: 'create',
        label: 'Nova podstranica',
        icon: Add,
        search: 'create new page stranica',
    },
    { id: 'page', label: 'Veza na stranicu', icon: Book, search: 'page wiki' },
    {
        id: 'file',
        label: 'Slika ili datoteka',
        icon: Paperclip,
        search: 'file image upload prilog',
    },
    { id: 'code', label: 'Blok kôda', icon: Code, search: 'code' },
    {
        id: 'divider',
        label: 'Razdjelnik',
        icon: Remove,
        search: 'divider horizontal line',
    },
] as const;
export type BlockCommand = (
    | typeof actions
    | typeof formats
    | typeof inserts
    | typeof columns
)[number]['id'];
export type MenuState = {
    block: Block;
    mode: 'insert' | 'slash' | 'edit';
    top: number;
    left: number;
};

export function KnowledgeBlockMenu({
    menu,
    rows,
    choose,
    createPage,
    close,
}: {
    menu: MenuState;
    rows: Summary[];
    createPage?: (title: string) => Promise<{ id: string; title: string }>;
    choose: (id: BlockCommand, row?: Pick<Summary, 'id' | 'title'>) => void;
    close: (refocus: boolean, text?: string) => void;
}) {
    const [page, setPage] = useState<'page' | 'database' | 'create'>();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const popup = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const { block, mode } = menu;
    const editing = mode === 'edit';
    const options = editing
        ? [
              ...actions.filter(
                  ({ id }) =>
                      (id !== 'unwrap' ||
                          block.inColumn ||
                          block.type === 'knowledge-columns') &&
                      !(id === 'up' && block.first) &&
                      !(id === 'down' && block.last),
              ),
              ...(block.type === 'heading' && !block.inColumn
                  ? columns.map((column) => ({
                        ...column,
                        label: `Grupiraj u ${column.label}`,
                    }))
                  : []),
              ...formats.filter(({ id }) =>
                  block.type === 'list'
                      ? ['check', 'bullet', 'number'].includes(id)
                      : ['heading', 'paragraph', 'quote'].includes(block.type),
              ),
          ]
        : [...formats, ...inserts, ...(block.inColumn ? [] : columns)];
    const search = normalizeAdminNavSearch(query);
    const prompt =
        page === 'database'
            ? 'Pronađi bazu'
            : page === 'create'
              ? 'Naslov podstranice'
              : page
                ? 'Pronađi stranicu'
                : 'Pretraži blokove';
    async function create() {
        if (!createPage || !query.trim() || pending) return;
        setPending(true);
        setError('');
        try {
            const row = await createPage(query.trim());
            choose('page', row);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : 'Stranica nije izrađena.',
            );
            setPending(false);
        }
    }
    const choices =
        page === 'create'
            ? [
                  {
                      key: 'create',
                      icon: Add,
                      label: pending ? 'Izrada…' : 'Izradi i poveži stranicu',
                      run: create,
                  },
              ]
            : page
              ? rows
                    .filter(
                        (row) =>
                            (page !== 'database' ||
                                (row.isDatabase && !row.isPlanner)) &&
                            normalizeAdminNavSearch(row.title).includes(search),
                    )
                    .map((row) => ({
                        key: row.id,
                        icon: page === 'database' ? LayoutGrid : Book,
                        label: row.title,
                        run: () => choose(page, row),
                    }))
              : options
                    .filter(
                        (o) =>
                            (o.id !== 'create' || createPage) &&
                            normalizeAdminNavSearch(
                                `${o.label} ${o.search}`,
                            ).includes(search),
                    )
                    .map((option) => ({
                        key: option.id,
                        icon: option.icon,
                        label: option.label,
                        run: () => {
                            if (
                                option.id === 'page' ||
                                option.id === 'database' ||
                                option.id === 'create'
                            ) {
                                setPage(option.id);
                                input.current?.focus();
                                setQuery('');
                                setActive(0);
                            } else choose(option.id);
                        },
                    }));
    useEffect(() => {
        input.current?.focus({ preventScroll: true });
    }, []);
    useEffect(() => {
        function outside(event: PointerEvent) {
            if (
                !pending &&
                event.target instanceof Node &&
                !popup.current?.contains(event.target)
            )
                close(false);
        }
        document.addEventListener('pointerdown', outside, true);
        return () => document.removeEventListener('pointerdown', outside, true);
    }, [close, pending]);
    useEffect(() => {
        popup.current
            ?.querySelectorAll('button')
            [active]?.scrollIntoView({ block: 'nearest' });
    }, [active]);
    return (
        <div
            ref={popup}
            className="ph-no-capture fixed z-[80] flex max-h-[min(21rem,75dvh)] w-64 max-w-[calc(100vw-1rem)] flex-col rounded-xl border bg-popover p-1.5 text-sm text-popover-foreground shadow-lg"
            style={{ top: menu.top, left: menu.left }}
        >
            <input
                ref={input}
                type="search"
                className="mb-1 rounded-md bg-muted/60 px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-primary"
                aria-label={prompt}
                placeholder={
                    page
                        ? `${prompt}…`
                        : editing
                          ? 'Radnje i oblikovanje…'
                          : 'Umetni blok…'
                }
                readOnly={pending}
                maxLength={512}
                value={query}
                onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                }}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || pending) return;
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        close(true);
                    }
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        if (!choices.length && !page && mode === 'slash')
                            close(true, `/${query}`);
                        else choices[active]?.run();
                    }
                    if (
                        choices.length &&
                        (event.key === 'ArrowDown' || event.key === 'ArrowUp')
                    ) {
                        event.preventDefault();
                        setActive(
                            (active +
                                (event.key === 'ArrowDown' ? 1 : -1) +
                                choices.length) %
                                choices.length,
                        );
                    }
                }}
            />
            <div className="min-h-0 overflow-y-auto overscroll-contain">
                {error && (
                    <p role="alert" className="p-2 text-red-600">
                        {error}
                    </p>
                )}
                {choices.map(({ key, icon: Icon, label, run }, index) => (
                    <button
                        type="button"
                        key={key}
                        disabled={
                            pending || (page === 'create' && !query.trim())
                        }
                        data-current={active === index}
                        className={cx(
                            'flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-accent focus-visible:bg-accent',
                            active === index && 'bg-accent',
                            key === 'delete' && 'text-red-600',
                        )}
                        onClick={run}
                    >
                        <Icon className="size-4 shrink-0" />
                        <span className="truncate">{label}</span>
                    </button>
                ))}
                {!choices.length && (
                    <p className="p-3 text-muted-foreground">
                        {!page && mode === 'slash'
                            ? 'Pritisnite Enter za unos teksta.'
                            : 'Nema rezultata.'}
                    </p>
                )}
            </div>
        </div>
    );
}
