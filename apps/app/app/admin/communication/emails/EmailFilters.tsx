'use client';

import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import {
    ArrowRight,
    Clear,
    Edit,
    Filter,
    Mail,
    Paperclip,
    Search,
    Warning,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { getStatusMetadata } from './EmailStatusBadge';
import type { emailListQuery } from './emailListQuery';

const filters = [
    { view: '', label: 'Sve', icon: Mail },
    { view: 'manual', label: 'Ručne', icon: Edit },
    { view: 'issues', label: 'Neuspjele', icon: Warning },
    { view: 'attachments', label: 'S prilozima', icon: Paperclip },
] as const;

export function EmailFilters({
    query,
    term,
    searchAction,
}: {
    query: ReturnType<typeof emailListQuery>;
    term: string;
    searchAction: (data: FormData) => Promise<void>;
}) {
    const { view, search, status } = query;
    const path = KnownPages.CommunicationEmails;
    return (
        <div className="flex flex-col gap-2 border-b p-3 @5xl/history:flex-row @5xl/history:items-center @5xl/history:justify-between">
            <search className="min-w-0 flex-1">
                <form
                    action={searchAction}
                    key={JSON.stringify([search, status, view])}
                    className="flex min-w-0 flex-wrap items-center gap-2"
                >
                    {view && <input type="hidden" name="view" value={view} />}
                    <div className="min-w-0 grow basis-60 @5xl/history:max-w-md">
                        <Input
                            name="q"
                            maxLength={120}
                            type="search"
                            aria-label="Pretraži po naslovu, pošiljatelju ili primatelju"
                            placeholder="Naslov ili adresa"
                            defaultValue={term}
                            fullWidth
                            variant="soft"
                            startDecorator={
                                <Search className="ml-3 size-4 shrink-0 text-muted-foreground" />
                            }
                            endDecorator={
                                <>
                                    {search && (
                                        <IconButton
                                            title="Očisti pretragu"
                                            href={listHref(path, {
                                                view,
                                                status,
                                            })}
                                            size="sm"
                                        >
                                            <Clear className="size-4" />
                                        </IconButton>
                                    )}
                                    <IconButton
                                        type="submit"
                                        className="mr-1"
                                        title="Pretraži"
                                        size="sm"
                                    >
                                        <ArrowRight className="size-4" />
                                    </IconButton>
                                </>
                            }
                        />
                    </div>
                    <label className="flex h-10 w-full items-center gap-1.5 rounded-lg border px-2.5 @md/history:w-auto text-sm focus-within:ring-2 focus-within:ring-ring">
                        <Filter className="size-4 text-muted-foreground" />
                        <select
                            className="grow bg-card outline-hidden"
                            aria-label="Status slanja"
                            name="status"
                            defaultValue={status}
                            onChange={(event) =>
                                event.currentTarget.form?.requestSubmit()
                            }
                        >
                            <option value="">Svi statusi</option>
                            {(
                                [
                                    'queued',
                                    'sending',
                                    'sent',
                                    'failed',
                                    'bounced',
                                ] as const
                            ).map((item) =>
                                view !== 'issues' ||
                                item === 'failed' ||
                                item === 'bounced' ? (
                                    <option key={item} value={item}>
                                        {getStatusMetadata(item).label}
                                    </option>
                                ) : null,
                            )}
                        </select>
                    </label>
                </form>
            </search>
            <nav
                aria-label="Prikazi emailova"
                className="grid grid-cols-2 gap-1 text-sm @md/history:flex @md/history:flex-wrap"
            >
                {filters.map(({ view: next, label, icon: Icon }) => (
                    <Link
                        key={next}
                        prefetch={false}
                        className={cx(
                            'flex items-center gap-1.5 rounded-lg px-2.5 py-2 font-medium hover:bg-muted',
                            view === next
                                ? 'bg-muted text-foreground'
                                : 'text-muted-foreground',
                        )}
                        aria-current={view === next ? 'page' : undefined}
                        href={listHref(path, {
                            search,
                            view: next,
                            status:
                                next === 'issues' || view === 'issues'
                                    ? ''
                                    : status,
                        })}
                    >
                        <Icon className="size-4" />
                        {label}
                    </Link>
                ))}
            </nav>
        </div>
    );
}
