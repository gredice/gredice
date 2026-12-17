import { FinanceRecordHeader } from '@apps/app/app/admin/billing/FinanceRecordHeader';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Records/FinanceRecordHeader',
    component: FinanceRecordHeader,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'The current reference and status remain visible when details are closed, with a link back to the original results.',
            },
        },
    },
    args: {
        kind: 'transactions',
        reference: 'Transakcija #1412',
        status: 'completed',
        params: { list: 'transactions', page: '2', from: 'last-30-days' },
    },
} satisfies Meta<typeof FinanceRecordHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LinkedOffer: Story = {
    args: { kind: 'invoices', reference: 'Ponuda 2026-217', status: 'paid' },
};
export const ReceiptOnPhone: Story = {
    args: {
        kind: 'receipts',
        reference: 'Fiskalni račun 2026-001234-2026-00123456789',
        status: 'pending',
        params: { list: 'receipts', status: 'pending' },
    },
    render: (args) => (
        <div className="w-80 max-w-full">
            <FinanceRecordHeader {...args} />
        </div>
    ),
};
