import { getCmsPages } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { Stack } from '@gredice/ui/Stack';
import { ListSearch } from '../../../../components/admin/ListSearch';
import { AdminPageHeader } from '../../../../components/admin/navigation';
import { normalizeAdminNavSearch } from '../../../../components/admin/navigation/adminNavModel';
import { TableFilter } from '../../../../components/shared/filters';
import { auth } from '../../../../lib/auth/auth';
import {
    type ListSearchParams,
    listHref,
} from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { CmsPageCreateDropdownButton } from './CmsPageCreateDropdownButton';
import { CmsPagesTable } from './CmsPagesTable';
import { cmsListQuery } from './cmsListQuery';

export const dynamic = 'force-dynamic';

const states = [
    { value: '', label: 'Sve' },
    { value: 'in-review', label: 'Za pregled' },
    { value: 'draft', label: 'Skice' },
    { value: 'published', label: 'Objavljeno' },
];

export default async function CmsPagesPage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);
    const query = cmsListQuery(await searchParams);
    const search = normalizeAdminNavSearch(query.q);
    const pages = (await getCmsPages()).filter(
        (page) =>
            (!query.state || query.state === page.state) &&
            (!query.kind || query.kind === page.contentKind) &&
            (!search ||
                normalizeAdminNavSearch(`${page.title} /${page.slug}`).includes(
                    search,
                )),
    );

    return (
        <Stack spacing={4}>
            <AdminPageHeader
                actions={<CmsPageCreateDropdownButton query={query} />}
            />
            <nav aria-label="Status stranica" className="flex flex-wrap gap-1">
                {states.map(({ value, label }) => (
                    <Button
                        key={value}
                        href={listHref(KnownPages.CmsPages, {
                            ...query,
                            state: value,
                        })}
                        size="sm"
                        variant={query.state === value ? 'solid' : 'plain'}
                        aria-current={
                            query.state === value ? 'page' : undefined
                        }
                    >
                        {label}
                    </Button>
                ))}
            </nav>
            <div className="flex flex-wrap items-center gap-2">
                <ListSearch placeholder="Naslov ili slug" />
                <TableFilter
                    filters={[
                        {
                            key: 'kind',
                            label: 'Vrsta sadržaja',
                            options: [
                                { value: '', label: 'Sve vrste' },
                                { value: 'page', label: 'Stranica' },
                                { value: 'blog', label: 'Blog' },
                                { value: 'changelog', label: 'Changelog' },
                            ],
                        },
                    ]}
                />
                <Chip size="sm">Rezultata: {pages.length}</Chip>
            </div>
            <Card>
                <CardOverflow>
                    <CmsPagesTable pages={pages} query={query} />
                </CardOverflow>
            </Card>
        </Stack>
    );
}
