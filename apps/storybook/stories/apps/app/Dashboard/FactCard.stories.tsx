import { FactCard } from '@apps/app/components/admin/cards/FactCard';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Dashboard/FactCard',
    component: FactCard,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'FactCard presents an admin metric with its current value and optional comparison against a previous value.',
            },
        },
    },
    args: {
        beforeValue: 108,
        header: 'Active subscriptions',
        value: 126,
    },
    render: (args) => (
        <div className="w-72">
            <FactCard {...args} />
        </div>
    ),
} satisfies Meta<typeof FactCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutChange: Story = {
    args: {
        beforeValue: undefined,
        header: 'Open tasks',
        value: 34,
    },
};
