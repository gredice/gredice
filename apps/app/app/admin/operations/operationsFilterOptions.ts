import {
    type FilterOption,
    TIME_FILTER_OPTIONS,
} from '@gredice/ui/TableFilter/model';
import { operationStatusLabels } from './operationListLabels';
import type { OperationEntityFilterOption } from './operationsListTypes';

export function operationsFilterOptions(
    operations: OperationEntityFilterOption[],
): FilterOption[] {
    return [
        TIME_FILTER_OPTIONS,
        {
            key: 'operations',
            label: 'Vrsta radnje',
            kind: 'multi',
            options: operations,
        },
        {
            key: 'type',
            label: 'Vrsta zapisa',
            options: [
                { value: '', label: 'Svi zapisi' },
                { value: 'operation', label: 'Radnje' },
                { value: 'sowing', label: 'Sijanje' },
            ],
        },
        {
            key: 'status',
            label: 'Status',
            kind: 'multi',
            options: Object.entries(operationStatusLabels).map(
                ([value, label]) => ({ value, label }),
            ),
        },
    ];
}
