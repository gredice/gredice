'use client';

import { Calendar, Check, Truck } from '@gredice/ui/icons';
import { TableFilter } from '../../../../components/shared/filters';
import {
    deliveryRequestDefaults,
    deliveryRequestFields,
} from './deliveryRequestFilterOptions';

const filters = deliveryRequestFields.map((field) => {
    const Icon =
        field.kind === 'date'
            ? Calendar
            : field.key === 'status'
              ? Check
              : field.key === 'mode'
                ? Truck
                : undefined;
    return Icon ? { ...field, icon: <Icon className="size-4" /> } : field;
});

export function DeliveryRequestsFilters({
    resultCount,
    counts,
}: {
    resultCount: number;
    counts?: Record<string, number>;
}) {
    const choices = filters.map((field) => {
        if (!counts || field.kind !== 'multi') return field;
        return {
            ...field,
            options: field.options.map((option) => ({
                ...option,
                count: counts[`${field.key}:${option.value}`] ?? 0,
            })),
        };
    });
    return (
        <TableFilter
            filters={choices}
            defaultValues={deliveryRequestDefaults}
            advanced
            legacyDate
            resultCount={resultCount}
            presets={[
                { name: 'Svi', values: { from: 'all', status: 'all' } },
                { name: 'Za danas', values: { from: 'all', slot: 'today' } },
                {
                    name: 'Bez termina',
                    values: { from: 'all', slot: 'missing' },
                },
                { name: 'Aktivni', values: { from: 'all', status: 'active' } },
            ]}
        />
    );
}
