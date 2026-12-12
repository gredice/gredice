'use client';

import { Check, ListTodo, Megaphone } from '@gredice/ui/icons';
import {
    type FilterOption,
    TableFilter,
} from '../../../../components/shared/filters';
import { lookupAdminFilterOptions } from '../../../api/admin/filter-options/lookup';
import { completionField, stateField } from './directoryFilters';

const lookupOperations = lookupAdminFilterOptions('operation');

export function EntitiesFilters({
    operationOptions,
}: {
    operationOptions?: FilterOption['options'];
}) {
    const filters: FilterOption[] = [
        { ...completionField, icon: <Check className="size-4" /> },
        { ...stateField, icon: <Megaphone className="size-4" /> },
    ];
    if (operationOptions) {
        filters.push({
            key: 'operations',
            label: 'Radnje',
            icon: <ListTodo className="size-4" />,
            kind: 'multi',
            lookup: lookupOperations,
            options: operationOptions,
        });
    }
    return (
        <TableFilter
            filters={filters}
            presets={[
                {
                    name: 'Nepotpuni zapisi',
                    values: { completion: 'incomplete' },
                },
                { name: 'Neobjavljene skice', values: { state: 'draft' } },
            ]}
        />
    );
}
