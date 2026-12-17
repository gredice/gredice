import { Filter, Truck, User } from '@gredice/ui/icons';
import {
    type FilterOption,
    TableFilter,
    TIME_FILTER_OPTIONS,
} from '@gredice/ui/TableFilter';
import {
    type FilterGroup,
    isActive,
    normalizeFilterText,
} from '@gredice/ui/TableFilter/model';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

const deliveryFields: FilterOption[] = [
    {
        key: 'status',
        label: 'Status',
        kind: 'multi',
        icon: <Filter className="size-4" />,
        exclusive: ['active'],
        options: [
            { value: 'active', label: 'Aktivni statusi' },
            { value: 'pending', label: 'Na čekanju' },
            { value: 'confirmed', label: 'Potvrđen' },
            { value: 'preparing', label: 'U pripremi' },
            { value: 'ready', label: 'Spreman' },
            { value: 'fulfilled', label: 'Ispunjen' },
            { value: 'cancelled', label: 'Otkazan' },
        ],
    },
    {
        ...TIME_FILTER_OPTIONS,
        key: 'slot',
        label: 'Termin dostave',
        options: [
            { value: 'missing', label: 'Bez termina' },
            { value: 'present', label: 'Ima termin' },
            { value: 'tomorrow', label: 'Sutra' },
            ...TIME_FILTER_OPTIONS.options,
        ],
    },
    {
        key: 'mode',
        label: 'Način dostave',
        kind: 'multi',
        icon: <Truck className="size-4" />,
        options: [
            { value: 'delivery', label: 'Dostava' },
            { value: 'pickup', label: 'Preuzimanje' },
        ],
    },
];
const today = { status: 'preparing,ready', slot: 'today' };
const accounts = [
    { value: '17', label: 'Iva Žunić · 17' },
    { value: '18', label: 'Iva Žunić · 18' },
    { value: '23', label: 'Ana Đurić · 23' },
];

function ControlledTableFilter({
    filters,
    initial = {},
    advanced,
    pending,
    resultCount,
}: {
    filters: FilterOption[];
    initial?: Record<string, string>;
    advanced?: boolean;
    pending?: boolean;
    resultCount?: number;
}) {
    const [current, setCurrent] = useState(initial);
    function apply(changes: Record<string, string>) {
        setCurrent((previous) =>
            Object.fromEntries(
                Object.entries({ ...previous, ...changes }).filter(
                    ([, value]) => isActive(value),
                ),
            ),
        );
    }

    return (
        <div className="max-w-3xl space-y-4">
            <TableFilter
                filters={filters}
                advanced={advanced}
                pending={pending}
                resultCount={current === initial ? resultCount : undefined}
                currentFilters={current}
                onFilterChange={(key, value) => apply({ [key]: value })}
                onApply={apply}
                onReset={() => setCurrent(initial)}
                onClearAll={() => setCurrent({})}
            />
            <pre className="whitespace-pre-wrap wrap-anywhere rounded-md border p-3 text-xs">
                {JSON.stringify(current, null, 2)}
            </pre>
        </div>
    );
}

const meta = {
    title: 'packages/ui/Inputs/TableFilter',
    component: ControlledTableFilter,
    tags: ['autodocs'],
    args: { filters: deliveryFields },
    parameters: {
        layout: 'padded',
        docs: {
            description: {
                component:
                    'Admin lists use editable chips and a searchable field picker. Apply merges the changed fields in one navigation. The preview below each example shows the committed values.',
            },
        },
    },
} satisfies Meta<typeof ControlledTableFilter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TimeOnly: Story = {
    args: { filters: [TIME_FILTER_OPTIONS], initial: { from: 'last-30-days' } },
};

export const MultipleFilters: Story = { args: { initial: today } };

export const MobileDraft: Story = {
    globals: { viewport: { value: 'mobile1', isRotated: false } },
    args: { initial: { status: 'pending,preparing,ready', mode: '!delivery' } },
};

export const AdvancedGroups: Story = {
    parameters: {
        docs: {
            description: {
                story: 'Show ready deliveries due today or pickups without an appointment.',
            },
        },
    },
    args: {
        advanced: true,
        initial: {
            rules: JSON.stringify({
                join: 'or',
                rules: [
                    {
                        join: 'and',
                        rules: [
                            { key: 'mode', value: 'delivery' },
                            { key: 'status', value: 'ready' },
                            { key: 'slot', value: 'today' },
                        ],
                    },
                    {
                        join: 'and',
                        rules: [
                            { key: 'mode', value: 'pickup' },
                            { key: 'slot', value: 'missing' },
                        ],
                    },
                ],
            } satisfies FilterGroup),
        },
    },
};

export const Sunflowers: Story = {
    args: {
        initial: { accountId: '17', amount: 'between:100:250' },
        filters: [
            {
                key: 'accountId',
                label: 'Račun',
                kind: 'multi',
                icon: <User className="size-4" />,
                options: accounts,
                lookup: async (query, signal) => {
                    await new Promise((resolve) => setTimeout(resolve, 350));
                    signal.throwIfAborted();
                    return accounts.filter(({ label }) =>
                        normalizeFilterText(label).includes(
                            normalizeFilterText(query),
                        ),
                    );
                },
            },
            {
                key: 'amount',
                label: 'Iznos',
                kind: 'number',
                unit: 'suncokreta',
                options: [],
            },
            {
                key: 'reason',
                label: 'Razlog',
                kind: 'text',
                allowEmpty: true,
                options: [],
            },
        ],
    },
};

export const Updating: Story = { args: { initial: today, pending: true } };
export const NoMatches: Story = { args: { initial: today, resultCount: 0 } };
export const StaleSelection: Story = {
    args: { initial: { status: 'archived' } },
};
