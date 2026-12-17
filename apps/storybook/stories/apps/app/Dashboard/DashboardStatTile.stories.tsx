import { DashboardStatTile } from '@apps/app/components/admin/dashboard/DashboardStatTile';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Dashboard/DashboardStatTile',
    component: DashboardStatTile,
    tags: ['autodocs'],
    args: {
        label: 'Računi',
        value: 3812,
        created: 17,
        period: '2026-10-01..2026-10-07',
    },
    parameters: {
        docs: {
            description: {
                component:
                    'Totals and creations link to different list scopes when the metric has a matching admin list.',
            },
        },
    },
} satisfies Meta<typeof DashboardStatTile>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Accounts: Story = { args: { href: '/admin/accounts' } };
export const NoMatchingList: Story = { args: { label: 'Blokovi', created: 0 } };
export const Narrow: Story = {
    args: {
        label: 'Zahtjevi za dostavu',
        href: '/admin/delivery/requests',
        allStatuses: true,
    },
    render: (args) => (
        <div className="w-40">
            <DashboardStatTile {...args} />
        </div>
    ),
};
