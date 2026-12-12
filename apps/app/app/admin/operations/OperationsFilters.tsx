'use client';

import { Calendar, ListTodo } from '@gredice/ui/icons';
import { ListSearch } from '../../../components/admin/ListSearch';
import { TableFilter } from '../../../components/shared/filters';
import { operationsFilterOptions } from './operationsFilterOptions';
import type { OperationEntityFilterOption } from './operationsListTypes';

export function OperationsFilters({
    operationOptions,
    resultCount,
}: {
    operationOptions: OperationEntityFilterOption[];
    resultCount: number;
}) {
    const filters = operationsFilterOptions(operationOptions).map((field) => ({
        ...field,
        icon:
            field.key === 'from' ? (
                <Calendar className="size-4" />
            ) : field.key === 'operations' ? (
                <ListTodo className="size-4" />
            ) : undefined,
    }));
    return (
        <div className="space-y-2">
            <TableFilter
                filters={filters}
                advanced
                resultCount={resultCount}
                defaultValues={{ from: 'last-14-days' }}
                presets={[
                    { name: 'Sve radnje i sijanja', values: { from: 'all' } },
                    { name: 'Danas', values: { from: 'today' } },
                    {
                        name: 'Čeka verifikaciju',
                        values: { from: 'all', status: 'pendingVerification' },
                    },
                    {
                        name: 'Blokirano',
                        values: { from: 'all', status: 'blocked' },
                    },
                ]}
            />
            <ListSearch placeholder="Naziv radnje, mjesto ili korisnik" />
        </div>
    );
}
