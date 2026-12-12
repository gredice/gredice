'use client';

import { Check } from '@gredice/ui/icons';
import { ListSearch } from '../../../components/admin/ListSearch';
import {
    type FilterOption,
    TableFilter,
    TIME_FILTER_OPTIONS,
} from '../../../components/shared/filters';
import { RaisedBedStatusDisplayItems } from './[raisedBedId]/RaisedBedStatusItems';

// Raised bed status filter options
const BED_STATUS_FILTER_OPTIONS: FilterOption = {
    key: 'status',
    label: 'Status gredice',
    icon: <Check className="size-4" />,
    options: [
        { value: 'all', label: 'Svi statusi' },
        ...RaisedBedStatusDisplayItems.map(({ value, label }) => ({
            value,
            label,
        })),
    ],
};

export function RaisedBedsFilters() {
    const filters = [BED_STATUS_FILTER_OPTIONS, TIME_FILTER_OPTIONS];

    return (
        <div className="flex flex-wrap items-center gap-2">
            <ListSearch placeholder="Broj ili naziv gredice" />
            <TableFilter
                filters={filters}
                defaultValues={{
                    status: 'active',
                }}
                className="flex"
            />
        </div>
    );
}
