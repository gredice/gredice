import { IconButton } from '@gredice/ui/IconButton';
import {
    Bookmark,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
} from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import Link from 'next/link';
import {
    type ComponentProps,
    type ReactNode,
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';
import { KnowledgeSearch } from './KnowledgeSearch';
import { KnowledgeSidebar, type SidebarProps } from './KnowledgeSidebar';
import { useKnowledgePreferences } from './useKnowledgePreferences';

export type LayoutProps = Omit<
    SidebarProps,
    'visits' | 'onSearch' | 'favorites' | 'onFavorite' | 'embedded'
> & {
    preferenceScope: string;
    children: ReactNode;
    createSlot?: ReactNode;
    searchAction: ComponentProps<typeof KnowledgeSearch>['searchAction'];
};

export function KnowledgeLayout({
    preferenceScope,
    children,
    createSlot,
    searchAction,
    ...props
}: LayoutProps) {
    const { base, selected, rows } = props;
    const preferences = useKnowledgePreferences(
        preferenceScope,
        rows,
        selected,
    );
    const { width, collapsed, favorites, toggleFavorite, visits, update } =
        preferences;
    const [drawer, setDrawer] = useState(false);
    const [search, setSearch] = useState(false);
    const sidebar = useRef<HTMLElement>(null);
    const searchPanel = useRef<HTMLDivElement>(null);
    const selectedRow = rows.find(
        (row) => row.id === selected && !row.trashedAt,
    );
    const pinned = !!selected && favorites.includes(selected);
    const openSearch = useCallback(() => {
        setDrawer(false);
        setSearch(true);
    }, []);

    useEffect(() => {
        function shortcut(event: KeyboardEvent) {
            if (
                event.defaultPrevented ||
                event.isComposing ||
                event.shiftKey ||
                event.altKey ||
                !(event.metaKey || event.ctrlKey) ||
                event.key.toLowerCase() !== 'k'
            )
                return;
            if (
                event.target instanceof Element &&
                event.target.closest('[role="dialog"]')
            )
                return;
            event.preventDefault();
            openSearch();
        }
        document.addEventListener('keydown', shortcut);
        return () => document.removeEventListener('keydown', shortcut);
    }, [openSearch]);

    function size(next: number) {
        return Math.max(216, Math.min(420, Math.round(next)));
    }

    const outline = (
        <KnowledgeSidebar
            {...props}
            visits={visits}
            onSearch={openSearch}
            favorites={favorites}
            onFavorite={toggleFavorite}
            onCreateRoot={
                props.onCreateRoot &&
                (() => {
                    setDrawer(false);
                    props.onCreateRoot?.();
                })
            }
            onCreateChild={
                props.onCreateChild &&
                ((row) => {
                    setDrawer(false);
                    props.onCreateChild?.(row);
                })
            }
        />
    );
    return (
        <div className="@container/wiki min-w-0">
            <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div className="flex items-center gap-1">
                    <IconButton
                        title={
                            collapsed
                                ? 'Prikaži bočnu traku'
                                : 'Sakrij bočnu traku'
                        }
                        aria-expanded={!collapsed}
                        className="hidden @3xl/wiki:inline-flex"
                        size="sm"
                        onClick={() => update({ collapsed: !collapsed })}
                    >
                        {collapsed ? (
                            <PanelLeftOpen className="size-4" />
                        ) : (
                            <PanelLeftClose className="size-4" />
                        )}
                    </IconButton>
                    <IconButton
                        title="Otvori navigaciju"
                        className="@3xl/wiki:hidden"
                        size="sm"
                        onClick={() => setDrawer(true)}
                    >
                        <Menu className="size-4" />
                    </IconButton>
                    <h1 className="mx-1 text-base font-semibold">
                        <Link href={base}>Baza znanja</Link>
                    </h1>
                    <IconButton
                        title="Pretraži sve prostore"
                        aria-keyshortcuts="Meta+K Control+K"
                        size="sm"
                        onClick={openSearch}
                    >
                        <Search className="size-4" />
                    </IconButton>
                    {selectedRow && (
                        <IconButton
                            title={
                                pinned
                                    ? 'Ukloni iz omiljenih'
                                    : 'Dodaj u omiljene'
                            }
                            size="sm"
                            aria-pressed={pinned}
                            onClick={() => toggleFavorite(selectedRow.id)}
                        >
                            <Bookmark
                                className={
                                    pinned ? 'size-4 fill-current' : 'size-4'
                                }
                            />
                        </IconButton>
                    )}
                </div>
                {createSlot && (
                    <div className="flex flex-wrap gap-1">{createSlot}</div>
                )}
            </header>
            <div className="flex min-w-0 items-start gap-5">
                {!collapsed && (
                    <aside
                        ref={sidebar}
                        style={{ width }}
                        className="sticky top-3 hidden h-[calc(100dvh-3rem)] max-w-[42%] shrink-0 rounded-lg bg-muted/40 @3xl/wiki:block"
                        aria-label="Navigacija baze znanja"
                    >
                        {outline}
                        <button
                            type="button"
                            className="absolute -right-2 top-0 h-full w-2 touch-none cursor-col-resize rounded hover:bg-primary/15 focus-visible:bg-primary/20"
                            aria-label="Širina bočne trake"
                            title="Povucite za promjenu širine ili pritisnite strelice. Enter vraća zadanu širinu."
                            onKeyDown={(event) => {
                                if (
                                    event.key !== 'ArrowLeft' &&
                                    event.key !== 'ArrowRight'
                                )
                                    return;
                                event.preventDefault();
                                update({
                                    width: size(
                                        width +
                                            (event.key === 'ArrowRight'
                                                ? 16
                                                : -16),
                                    ),
                                });
                            }}
                            onClick={(event) => {
                                if (!event.detail || event.detail === 2)
                                    update({ width: 264 });
                            }}
                            onPointerDown={(event) =>
                                event.currentTarget.setPointerCapture(
                                    event.pointerId,
                                )
                            }
                            onPointerMove={(event) => {
                                if (
                                    sidebar.current &&
                                    event.currentTarget.hasPointerCapture(
                                        event.pointerId,
                                    )
                                ) {
                                    const panel = sidebar.current;
                                    panel.style.width = `${size(event.clientX - panel.getBoundingClientRect().left)}px`;
                                }
                            }}
                            onLostPointerCapture={() => {
                                if (sidebar.current)
                                    update({
                                        width: size(
                                            sidebar.current.offsetWidth,
                                        ),
                                    });
                            }}
                        />
                    </aside>
                )}
                <div className="min-w-0 flex-1">{children}</div>
            </div>
            <Modal
                open={drawer}
                onOpenChange={setDrawer}
                onClickCapture={(event) => {
                    if (
                        event.target instanceof Element &&
                        event.target.closest('a[href]')
                    )
                        setDrawer(false);
                }}
                title="Navigacija baze znanja"
                className="ph-no-capture"
            >
                <div className="h-[78dvh]">{drawer && outline}</div>
            </Modal>
            <Modal
                open={search}
                onOpenChange={setSearch}
                initialFocus={() =>
                    searchPanel.current?.querySelector('input') ?? false
                }
                title="Pretraži sve prostore"
                className="ph-no-capture max-w-2xl"
            >
                {search && (
                    <div ref={searchPanel} className="space-y-3">
                        <h2 className="font-semibold">Pretraži sve prostore</h2>
                        <KnowledgeSearch
                            base={base}
                            searchAction={searchAction}
                            quickRows={rows}
                            onOpen={() => setSearch(false)}
                        />
                    </div>
                )}
            </Modal>
        </div>
    );
}
