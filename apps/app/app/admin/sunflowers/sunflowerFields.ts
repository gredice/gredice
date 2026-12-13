import type { FilterOption } from '@gredice/ui/TableFilter/model';

export const sunflowerFields = {
    userId: { key: 'userId', label: 'Korisnik', kind: 'multi', options: [] },
    accountId: { key: 'accountId', label: 'Račun', kind: 'multi', options: [] },
    amount: {
        key: 'amount',
        label: 'Iznos',
        kind: 'number',
        unit: 'suncokreta',
        options: [],
    },
    reason: {
        key: 'reason',
        label: 'Razlog',
        kind: 'text',
        allowEmpty: true,
        options: [],
    },
} satisfies Record<string, FilterOption>;
