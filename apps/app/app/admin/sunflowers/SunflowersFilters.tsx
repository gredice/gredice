'use client';

import { Bank, User } from '@gredice/ui/icons';
import {
    type FilterOption,
    TableFilter,
    TIME_FILTER_OPTIONS,
} from '../../../components/shared/filters';
import { lookupAdminFilterOptions } from '../../api/admin/filter-options/lookup';
import { sunflowerFields } from './sunflowerFields';

const lookupUsers = lookupAdminFilterOptions('user');
const lookupAccounts = lookupAdminFilterOptions('account');

export function SunflowersFilters({
    users,
    accounts,
}: {
    users: FilterOption['options'];
    accounts: FilterOption['options'];
}) {
    return (
        <TableFilter
            filters={[
                TIME_FILTER_OPTIONS,
                {
                    ...sunflowerFields.userId,
                    icon: <User className="size-4" />,
                    options: users,
                    lookup: lookupUsers,
                },
                {
                    ...sunflowerFields.accountId,
                    icon: <Bank className="size-4" />,
                    options: accounts,
                    lookup: lookupAccounts,
                },
                sunflowerFields.amount,
                sunflowerFields.reason,
            ]}
            defaultValues={{ from: 'last-30-days' }}
            presets={[
                { name: 'Danas', values: { from: 'today' } },
                { name: 'Ovaj mjesec', values: { from: 'this-month' } },
                { name: 'Sva razdoblja', values: { from: 'all' } },
            ]}
        />
    );
}
