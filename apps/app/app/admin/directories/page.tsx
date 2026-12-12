'use client';

import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import { useAdminNavModules } from '../../../components/admin/navigation/adminNavModules';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';

export default function DirectoriesPage() {
    const params = useSearchParams();
    const [query, setQuery] = useState(params?.get('q') ?? '');

    function updateQuery(value: string) {
        setQuery(value);
        const url = new URL(window.location.href);
        if (value) url.searchParams.set('q', value);
        else url.searchParams.delete('q');
        window.history.replaceState(null, '', url);
    }

    const records = useAdminNavModules().find(
        (module) => module.key === 'records',
    );
    const words = normalizeAdminNavSearch(query).split(/\s+/u);
    const groups =
        records?.entries.flatMap((entry) => {
            if (entry.kind !== 'group' || entry.shortcut) return [];
            const links = entry.links.filter((link) => {
                const names = normalizeAdminNavSearch(
                    `${entry.label} ${link.label}`,
                );
                return words.every((word) => names.includes(word));
            });
            return links.length ? [{ ...entry, links }] : [];
        }) ?? [];

    return (
        <Stack spacing={4}>
            <Input
                id="directory-search"
                fullWidth
                type="search"
                aria-label="Pretraži kategorije i vrste zapisa"
                placeholder="Pretraži kategorije i vrste zapisa"
                value={query}
                onChange={(event) => updateQuery(event.target.value)}
            />
            <span role="status" className="text-sm text-muted-foreground">
                Vrste zapisa:{' '}
                {groups.reduce((sum, group) => sum + group.links.length, 0)}
            </span>
            {groups.map((group) => (
                <section key={group.key} className="space-y-2">
                    <Typography component="h2" level="body2" semiBold>
                        {group.label}
                    </Typography>
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {group.links.map((link) => (
                            <li key={link.href} className="min-w-0">
                                <Link
                                    prefetch={false}
                                    href={link.href}
                                    className="flex h-full items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <span className="shrink-0 text-muted-foreground">
                                        {link.icon}
                                    </span>
                                    <span className="[overflow-wrap:anywhere]">
                                        {link.label}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
            {!groups.length && (
                <Stack spacing={2} className="items-center py-4">
                    <NoDataPlaceholder>
                        {query
                            ? 'Nema vrsta zapisa koje odgovaraju pretrazi.'
                            : 'Nema dostupnih vrsta zapisa.'}
                    </NoDataPlaceholder>
                    {query && (
                        <Button
                            variant="outlined"
                            size="sm"
                            onClick={() => {
                                updateQuery('');
                                document
                                    .getElementById('directory-search')
                                    ?.focus();
                            }}
                        >
                            Očisti pretragu
                        </Button>
                    )}
                </Stack>
            )}
        </Stack>
    );
}
