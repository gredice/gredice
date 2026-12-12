import {
    type FilterOption,
    TIME_FILTER_OPTIONS,
} from '@gredice/ui/TableFilter/model';

export const deliveryRequestDefaults = {
    from: 'last-30-days',
    status: 'active',
};

export const deliveryRequestFields: FilterOption[] = [
    {
        key: 'status',
        label: 'Status zahtjeva',
        activeLabel: 'Status',
        kind: 'multi',
        exclusive: ['active'],
        options: [
            { value: 'all', label: 'Svi statusi' },
            { value: 'active', label: 'Aktivni statusi' },
            { value: 'pending', label: 'Na čekanju' },
            { value: 'confirmed', label: 'Potvrđen' },
            { value: 'preparing', label: 'U pripremi' },
            { value: 'ready', label: 'Spreman' },
            { value: 'deferred', label: 'Odgođen' },
            { value: 'failed', label: 'Neuspješan' },
            { value: 'fulfilled', label: 'Ispunjen' },
            { value: 'cancelled', label: 'Otkazan' },
        ],
    },
    {
        ...TIME_FILTER_OPTIONS,
        key: 'slot',
        label: 'Termin dostave',
        options: [
            { value: '', label: 'Svi termini' },
            { value: 'today', label: 'Danas' },
            { value: 'tomorrow', label: 'Sutra' },
            { value: 'next-7-days', label: 'Sljedećih 7 dana' },
            { value: 'missing', label: 'Bez termina' },
            { value: 'present', label: 'Ima termin' },
            ...TIME_FILTER_OPTIONS.options.filter(
                ({ value }) => value !== 'today' && value !== 'all',
            ),
        ],
    },
    { ...TIME_FILTER_OPTIONS, label: 'Datum izrade' },
    {
        key: 'mode',
        label: 'Način dostave',
        kind: 'multi',
        options: [
            { value: '', label: 'Svi načini' },
            { value: 'delivery', label: 'Dostava' },
            { value: 'pickup', label: 'Preuzimanje' },
        ],
    },
    {
        key: 'city',
        label: 'Grad',
        kind: 'text',
        allowEmpty: true,
        options: [],
    },
    {
        ...TIME_FILTER_OPTIONS,
        key: 'legacySlot',
        label: 'Termin ili datum izrade',
        hidden: true,
    },
];
