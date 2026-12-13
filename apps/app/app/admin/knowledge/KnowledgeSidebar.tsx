import type { KnowledgeSection } from '@gredice/storage/knowledge';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Bookmark,
    Delete,
    Down,
    History,
    Home,
    Inbox,
    LayoutGrid,
    ListTodo,
    Megaphone,
    Paperclip,
    Search,
    Settings,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { KnowledgeTree } from './KnowledgeTree';

export type SidebarProps = ComponentProps<typeof KnowledgeTree> & {
    section: KnowledgeSection;
    sections: KnowledgeSection[];
    related: string;
    view: string;
    visits: string[];
    unread?: number;
    onSearch: () => void;
};

const navigation = [
    { key: 'recent', label: 'Nedavno izmijenjeno', Icon: Home },
    { key: 'files', label: 'Datoteke', Icon: Paperclip },
    { key: 'trash', label: 'Smeće', Icon: Delete },
    { key: 'settings', label: 'Prostori i pristup', Icon: Settings },
];

export function KnowledgeSidebar({
    section,
    sections,
    view,
    related,
    visits,
    unread,
    onSearch,
    ...tree
}: SidebarProps) {
    const { base, selected, rows, favorites = [] } = tree;
    const admin = base === '/admin/knowledge';
    const byId = new Map(
        rows
            .filter((row) => row.sectionId === section.id && !row.trashedAt)
            .map((row) => [row.id, row]),
    );
    function shortcuts(ids: string[], favorite = false) {
        const pages = ids.flatMap((id) => byId.get(id) ?? []);
        if (!pages.length) return null;
        return (
            <details open={favorite} className="min-w-0">
                <summary className="cursor-pointer rounded px-1 py-1 text-xs font-medium text-muted-foreground hover:bg-muted">
                    {favorite ? 'Omiljene' : 'Nedavno otvoreno'} ·{' '}
                    {pages.length}
                </summary>
                <ul className="max-h-40 overflow-y-auto">
                    {pages.map((page) => (
                        <li
                            key={page.id}
                            className="flex items-center rounded hover:bg-muted"
                        >
                            <Link
                                prefetch={false}
                                href={`${base}/${page.id}`}
                                className="flex min-w-0 flex-1 items-center gap-2 p-1.5 text-sm"
                            >
                                {page.icon ? (
                                    <span aria-hidden>{page.icon}</span>
                                ) : favorite ? (
                                    <Bookmark className="size-4 shrink-0" />
                                ) : (
                                    <History className="size-4 shrink-0" />
                                )}
                                <span className="truncate">{page.title}</span>
                            </Link>
                            {favorite && (
                                <IconButton
                                    title={`Ukloni iz omiljenih · ${page.title}`}
                                    size="xs"
                                    onClick={() => tree.onFavorite?.(page.id)}
                                >
                                    <Bookmark className="size-3.5 fill-current" />
                                </IconButton>
                            )}
                        </li>
                    ))}
                </ul>
            </details>
        );
    }
    return (
        <div
            className={cx(
                'flex h-full min-w-0 flex-col gap-2 overflow-y-auto',
                !admin && 'p-2',
            )}
        >
            <div className="px-1">
                <DropdownMenu>
                    <DropdownMenuTrigger
                        className="flex w-full items-center gap-2 rounded-md p-1.5 text-left text-sm font-semibold hover:bg-muted"
                        aria-label="Odaberi prostor"
                    >
                        <LayoutGrid className="size-4 shrink-0" />
                        <span className="flex-1 truncate">{section.name}</span>
                        <Down className="size-4 shrink-0" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="start"
                        className="ph-no-capture max-w-72"
                    >
                        {sections.map((s) => (
                            <DropdownMenuItem key={s.id} asChild>
                                <Link
                                    prefetch={false}
                                    className="break-all"
                                    href={`${base}?section=${s.id}${related ? `&related=${encodeURIComponent(related)}` : ''}`}
                                >
                                    {s.name}
                                </Link>
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
                <p className="px-1.5 text-xs text-muted-foreground">
                    {section.restricted
                        ? 'Ograničen pristup'
                        : 'Administratori i članovi'}{' '}
                    · {section.canEdit ? 'Uređivanje' : 'Čitanje'}
                </p>
            </div>
            <nav aria-label="Prikazi" className="space-y-0.5">
                <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                    onClick={onSearch}
                >
                    <Search className="size-4" />
                    {admin ? 'Pretraži prostore' : 'Pretraži'}{' '}
                    {view && (
                        <kbd className="ml-auto rounded border bg-card px-1 text-xs text-muted-foreground">
                            ⌘ K
                        </kbd>
                    )}
                </button>
                {unread !== undefined && (
                    <Link
                        href={`${base}?section=${section.id}&view=inbox`}
                        prefetch={false}
                        aria-current={view === 'inbox' ? 'page' : undefined}
                        className={cx(
                            'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted',
                            view === 'inbox' &&
                                'bg-accent text-accent-foreground font-medium',
                        )}
                    >
                        <Inbox className="size-4" />
                        Za mene
                        {unread > 0 && (
                            <span className="ml-auto min-w-5 rounded-full bg-primary px-1 text-center text-xs tabular-nums text-primary-foreground">
                                {unread}
                            </span>
                        )}
                    </Link>
                )}
                {navigation.map(({ key, label, Icon }) => {
                    if (
                        (key === 'trash' && !section.canEdit) ||
                        (key === 'settings' && !admin)
                    )
                        return null;
                    return (
                        <Link
                            key={key}
                            href={`${base}?section=${section.id}&view=${key}`}
                            prefetch={false}
                            aria-current={view === key ? 'page' : undefined}
                            className={cx(
                                'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted',
                                view === key &&
                                    'bg-accent text-accent-foreground font-medium',
                            )}
                        >
                            <Icon className="size-4 shrink-0" />
                            {label}
                        </Link>
                    );
                })}
                {admin && (
                    <>
                        <Link
                            href={`${KnownPages.Projects}?section=${section.id}`}
                            prefetch={false}
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                        >
                            <ListTodo className="size-4" />
                            Projekti
                        </Link>
                        <Link
                            href={`${KnownPages.SocialPlanner}?section=${section.id}`}
                            prefetch={false}
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                        >
                            <Megaphone className="size-4" />
                            Planer objava
                        </Link>
                    </>
                )}
            </nav>
            {shortcuts(favorites, true)}
            {shortcuts(visits.filter((id) => id !== selected))}
            <KnowledgeTree {...tree} embedded />
        </div>
    );
}
