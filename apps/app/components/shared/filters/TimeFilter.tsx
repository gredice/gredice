'use client';

import { TableFilter, TIME_FILTER_OPTIONS } from './TableFilter';

export function TimeFilter({
    defaultPeriod = 'last-30-days',
}: {
    defaultPeriod?: string;
}) {
    return (
        <TableFilter
            filters={[TIME_FILTER_OPTIONS]}
            defaultValues={{ from: defaultPeriod }}
        />
    );
}
