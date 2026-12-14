'use client';

import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { ArrowRight, Clear, Edit, Funnel, Search } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { useEmailDraft } from '../EmailDraftProvider';
import type { emailListQuery } from './emailListQuery';
import { emailStatusLabels } from './emailPresentation';

const filters = [
    { view: 'manual', label: 'Ručne' },
    { view: 'issues', label: 'Neuspjele' },
    { view: 'attachments', label: 'S prilozima' },
];
const statuses = ['queued', 'sending', 'sent', 'failed', 'bounced'] as const;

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
    const { compose, hasDraft } = useEmailDraft();
    const [opened, setOpened] = useState<'search' | 'filters'>();
    const [checked, setChecked] = useState<string[]>([]);
    const [delivery, setDelivery] = useState('');
    const count = (view ? view.split(',').length : 0) + Number(Boolean(status));
    return (
        <div className="ph-no-capture ph-mask flex items-center gap-1">
            <Popper
                align="end"
                className="ph-no-capture ph-mask w-[min(22rem,90vw)] p-2"
                open={opened === 'search'}
                onOpenChange={(open) => setOpened(open ? 'search' : undefined)}
                trigger={
                    <IconButton
                        title="Pretraži emailove"
                        className={cx(search && 'bg-muted text-emerald-700')}
                    >
                        <Search className="size-4" />
                    </IconButton>
                }
            >
                <form
                    action={async (data) => {
                        setOpened(undefined);
                        await searchAction(data);
                    }}
                >
                    <input type="hidden" name="view" value={view} />
                    <input type="hidden" name="status" value={status} />
                    <Input
                        name="q"
                        maxLength={120}
                        type="search"
                        aria-label="Pretraži po naslovu, pošiljatelju ili primatelju"
                        placeholder="Naslov ili adresa"
                        defaultValue={term}
                        fullWidth
                        variant="soft"
                        endDecorator={
                            <>
                                {search && (
                                    <IconButton
                                        title="Očisti pretragu"
                                        href={listHref(path, { view, status })}
                                        size="sm"
                                        onClick={() => setOpened(undefined)}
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
                </form>
            </Popper>
            <Popper
                align="end"
                className="ph-no-capture ph-mask max-w-[90vw] space-y-3 p-4 text-sm"
                open={opened === 'filters'}
                onOpenChange={(open) => {
                    if (open) {
                        setChecked(view.split(',').filter(Boolean));
                        setDelivery(status);
                    }
                    setOpened(open ? 'filters' : undefined);
                }}
                trigger={
                    <IconButton title="Filtri" className="relative">
                        <Funnel className="size-4" />
                        {count > 0 && (
                            <span className="absolute right-0 top-0 rounded-full bg-emerald-700 px-1 text-[10px] text-white">
                                {count}
                            </span>
                        )}
                    </IconButton>
                }
            >
                <label className="block font-medium">
                    Status slanja
                    <select
                        className="mt-1 h-9 w-full rounded-md border bg-card px-2 font-normal"
                        value={delivery}
                        onChange={(event) => setDelivery(event.target.value)}
                    >
                        <option value="">Svi statusi</option>
                        {statuses.map((item) =>
                            !checked.includes('issues') ||
                            item === 'failed' ||
                            item === 'bounced' ? (
                                <option key={item} value={item}>
                                    {emailStatusLabels[item]}
                                </option>
                            ) : null,
                        )}
                    </select>
                </label>
                {filters.map((item) => (
                    <label key={item.view} className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="size-4 accent-emerald-700"
                            checked={checked.includes(item.view)}
                            onChange={(event) => {
                                if (
                                    event.target.checked &&
                                    item.view === 'issues' &&
                                    delivery !== 'failed' &&
                                    delivery !== 'bounced'
                                )
                                    setDelivery('');
                                setChecked(
                                    event.target.checked
                                        ? [...checked, item.view]
                                        : checked.filter(
                                              (value) => value !== item.view,
                                          ),
                                );
                            }}
                        />
                        {item.label}
                    </label>
                ))}
                <div className="flex justify-between gap-2 border-t pt-3">
                    <Button
                        size="sm"
                        variant="plain"
                        href={listHref(path, { search })}
                        onClick={() => setOpened(undefined)}
                    >
                        Očisti filtre
                    </Button>
                    <Button
                        size="sm"
                        href={listHref(path, {
                            search,
                            status: delivery,
                            view: checked.join(','),
                        })}
                        onClick={() => setOpened(undefined)}
                    >
                        Primijeni
                    </Button>
                </div>
            </Popper>
            <IconButton
                className="bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-100"
                title={hasDraft ? 'Nastavi skicu' : 'Novi email'}
                onClick={() => compose()}
            >
                <Edit className="size-4" />
            </IconButton>
        </div>
    );
}
