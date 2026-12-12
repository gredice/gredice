import { getFarms } from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { List, ListItem } from '@gredice/ui/List';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { TimeFilter } from '../../../components/shared/filters/TimeFilter';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { auth } from '../../../lib/auth/auth';
import { listHref, listValue } from '../../../lib/utils/listQuery';
import {
    getTimeFilterRange,
    inTimeFilterRange,
} from '../../../lib/utils/timeFilters';
import { KnownPages } from '../../../src/KnownPages';

export const dynamic = 'force-dynamic';

export default async function FarmsPage({
    searchParams,
}: PageProps<'/admin/farms'>) {
    await auth(['admin']);
    const { from } = await searchParams;
    const range = getTimeFilterRange(typeof from === 'string' ? from : 'all');
    const farms = (await getFarms()).filter((farm) =>
        inTimeFilterRange(farm.createdAt, range),
    );

    return (
        <Stack spacing={4}>
            <div className="flex flex-wrap items-center gap-2">
                <TimeFilter defaultPeriod="all" />
                <span role="status" className="text-sm text-muted-foreground">
                    Farme: {farms.length}
                </span>
            </div>
            <Card>
                <CardOverflow>
                    {farms.length === 0 ? (
                        <div className="p-4">
                            <NoDataPlaceholder>Nema farmi</NoDataPlaceholder>
                            {range.fromDate && (
                                <Link
                                    className="block p-3 text-center text-sm text-primary underline"
                                    href={listHref(KnownPages.Farms, {
                                        from: 'all',
                                    })}
                                >
                                    Prikaži sve farme
                                </Link>
                            )}
                        </div>
                    ) : (
                        <List className="divide-y" spacing={0}>
                            {farms.map((farm) => (
                                <ListItem
                                    key={farm.id}
                                    href={listHref(KnownPages.Farm(farm.id), {
                                        from: listValue(from),
                                    })}
                                    className="rounded-none px-3 py-3 first:rounded-t-lg last:rounded-b-lg hover:bg-muted/40 sm:px-4"
                                    label={
                                        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                                            <Stack
                                                spacing={1}
                                                className="min-w-0"
                                            >
                                                <Typography
                                                    level="body1"
                                                    component="span"
                                                    semiBold
                                                    noWrap
                                                    className="text-foreground"
                                                >
                                                    {farm.name}
                                                </Typography>
                                                <Typography
                                                    level="body3"
                                                    className="font-mono text-muted-foreground"
                                                >
                                                    {farm.latitude.toFixed(4)}
                                                    °,{' '}
                                                    {farm.longitude.toFixed(4)}°
                                                </Typography>
                                            </Stack>
                                            <Typography
                                                level="body3"
                                                className="text-muted-foreground sm:text-right"
                                            >
                                                Kreirano:{' '}
                                                <LocalDateTime time={false}>
                                                    {farm.createdAt}
                                                </LocalDateTime>
                                            </Typography>
                                        </div>
                                    }
                                />
                            ))}
                        </List>
                    )}
                </CardOverflow>
            </Card>
        </Stack>
    );
}
