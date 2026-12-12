import { IconButton } from '@gredice/ui/IconButton';
import {
    Bookmark,
    Inbox,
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
import {
    useCloseAdminMenu,
    useKnowledgePanel,
} from '../../../components/admin/navigation/AdminNavPanelContext';
import { AdminPageHeader } from '../../../components/admin/navigation/AdminPageHeader';
import type { getKnowledgeInbox } from './actions';
import { KnowledgeInbox } from './KnowledgeInbox';
import { type KnowledgeSearch, KnowledgeSearchDialog } from './KnowledgeSearch';
import { KnowledgeSidebar, type SidebarProps } from './KnowledgeSidebar';
import { useKnowledgeContext } from './knowledgeHooks';
import { useKnowledgeInbox } from './useKnowledgeInbox';
import { useKnowledgePreferences } from './useKnowledgePreferences';

export type LayoutProps = Omit<
    SidebarProps,
    'visits' | 'onSearch' | 'favorites' | 'onFavorite' | 'embedded'
> & {
    preferenceScope: string;
    inboxAction?: typeof getKnowledgeInbox;
    inboxScope?: string;
    children: ReactNode;
    createSlot?: ReactNode;
    breadcrumbs?: ReactNode;
    searchAction: ComponentProps<typeof KnowledgeSearch>['searchAction'];
};

export function KnowledgeLayout({
    preferenceScope,
    inboxAction,
    inboxScope,
    children,
    createSlot,
    breadcrumbs,
    searchAction,
    ...props
}: LayoutProps) {
    const { base, selected, rows } = props;
    const admin = base === '/admin/knowledge';
    const closeMenu = useCloseAdminMenu();
    const inbox = useKnowledgeInbox(inboxScope ?? preferenceScope, inboxAction);
    const context = useKnowledgeContext();
    const [peekNav, setPeekNav] = useState(false);
    const preferences = useKnowledgePreferences(
        preferenceScope,
        rows,
        selected,
    );
    const {
        width,
        collapsed: savedCollapsed,
        favorites,
        toggleFavorite,
        visits,
        update,
    } = preferences;
    const collapsed = context?.activeRecordId ? !peekNav : savedCollapsed;
    function toggleNav() {
        if (context?.activeRecordId) setPeekNav(!peekNav);
        else update({ collapsed: !savedCollapsed });
    }
    const [drawer, setDrawer] = useState(false);
    const [search, setSearch] = useState(false);
    const sidebar = useRef<HTMLElement>(null);
    const selectedRow = rows.find(
        (row) => row.id === selected && !row.trashedAt,
    );
    const pinned = !!selected && favorites.includes(selected);
    const openSearch = useCallback(() => {
        setDrawer(false);
        closeMenu();
        setSearch(true);
    }, [closeMenu]);

    useEffect(() => {
        function shortcut(event: KeyboardEvent) {
            if (
                event.defaultPrevented ||
                event.isComposing ||
                event.shiftKey ||
                event.altKey ||
                !(event.metaKey || event.ctrlKey) ||
                (!['k', '\\'].includes(event.key.toLowerCase()) &&
                    event.code !== 'Backslash')
            )
                return;
            if (
                event.target instanceof Element &&
                event.target.closest('[role="dialog"]')
            )
                return;
            event.preventDefault();
            if (event.key === '\\' || event.code === 'Backslash') {
                if (admin) appPanel?.toggle();
                else if (
                    sidebar.current ||
                    window.matchMedia('(min-width: 800px)').matches
                )
                    toggleNav();
                else setDrawer((previous) => !previous);
            } else openSearch();
        }
        document.addEventListener('keydown', shortcut);
        return () => document.removeEventListener('keydown', shortcut);
    });

    function size(next: number) {
        return Math.max(216, Math.min(420, Math.round(next)));
    }

    const outline = (
        <KnowledgeSidebar
            {...props}
            visits={visits}
            unread={inboxAction ? inbox.unread : undefined}
            onSearch={openSearch}
            favorites={favorites}
            onFavorite={toggleFavorite}
            onCreateRoot={
                props.onCreateRoot &&
                (() => {
                    setDrawer(false);
                    closeMenu();
                    props.onCreateRoot?.();
                })
            }
            onCreateChild={
                props.onCreateChild &&
                ((row) => {
                    setDrawer(false);
                    closeMenu();
                    props.onCreateChild?.(row);
                })
            }
        />
    );

    const appPanel = useKnowledgePanel(admin ? outline : null);
    const actions = (
        <>
            <IconButton
                title="Pretraži sve prostore"
                aria-keyshortcuts="Meta+K Control+K"
                size="sm"
                onClick={openSearch}
            >
                <Search className="size-4" />
            </IconButton>
            {inboxAction && (
                <Link
                    href={`${base}?section=${props.section.id}&view=inbox`}
                    prefetch={false}
                    aria-label={`Za mene · ${inbox.unread} nepročitano`}
                    className={`relative flex size-8 items-center justify-center rounded hover:bg-muted ${admin || collapsed ? '' : '@3xl/wiki:hidden'}`}
                >
                    <Inbox className="size-4" />
                    {inbox.unread > 0 && (
                        <span className="absolute right-0.5 top-0.5 size-2 rounded-full bg-primary" />
                    )}
                </Link>
            )}
            {selectedRow && (
                <IconButton
                    title={pinned ? 'Ukloni iz omiljenih' : 'Dodaj u omiljene'}
                    size="sm"
                    aria-pressed={pinned}
                    onClick={() => toggleFavorite(selectedRow.id)}
                >
                    <Bookmark
                        className={pinned ? 'size-4 fill-current' : 'size-4'}
                    />
                </IconButton>
            )}
        </>
    );
    const content =
        props.view === 'inbox' && inboxAction ? (
            <KnowledgeInbox base={base} inbox={inbox} />
        ) : (
            children
        );
    const searchModal = (
        <KnowledgeSearchDialog
            open={search}
            onOpenChange={setSearch}
            base={base}
            searchAction={searchAction}
            quickRows={rows}
            visits={visits.filter((id) => id !== selected)}
            favorites={favorites}
        />
    );
    if (admin)
        return (
            <div className="@container/wiki min-w-0">
                <AdminPageHeader
                    heading={breadcrumbs ? 'Baza znanja' : undefined}
                    breadcrumbs={breadcrumbs}
                    actions={
                        <div className="ph-no-capture flex flex-wrap items-center justify-end gap-1">
                            {actions}
                            {createSlot}
                        </div>
                    }
                />
                {content}
                {searchModal}
            </div>
        );
    return (
        <div className="@container/wiki min-w-0">
            <header className="sticky top-0 z-30 mb-3 flex flex-wrap items-center justify-between gap-1 border-b bg-background py-1.5">
                <div className="flex items-center gap-0.5">
                    <IconButton
                        title={
                            collapsed
                                ? 'Prikaži bočnu traku'
                                : 'Sakrij bočnu traku'
                        }
                        aria-expanded={!collapsed}
                        className="hidden @3xl/wiki:inline-flex"
                        size="sm"
                        aria-keyshortcuts={'Meta+\\ Control+\\'}
                        onClick={toggleNav}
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
                    <h1 className="sr-only mx-1 text-base font-semibold @lg/wiki:not-sr-only">
                        <Link href={base}>Baza znanja</Link>
                    </h1>
                    {actions}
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
                        className="sticky top-16 hidden h-[calc(100dvh-5rem)] max-w-[42%] shrink-0 rounded-lg bg-muted/40 @3xl/wiki:block"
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
                <div className="min-w-0 flex-1">{content}</div>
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
            {searchModal}
        </div>
    );
}
