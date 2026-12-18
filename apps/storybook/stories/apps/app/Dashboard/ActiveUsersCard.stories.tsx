import { ActiveUsersCard } from '@apps/app/components/admin/dashboard/ActiveUsersCard';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const history = [3, 5, 4, 7, 3, 5, 6].map((daily, index) => ({
    date: `2026-12-${String(index + 6).padStart(2, '0')}`,
    daily,
    weekly: index < 3 ? 8 : 9,
    monthly: index < 5 ? 13 : 14,
}));
const activeUsers = { daily: 6, weekly: 9, monthly: 14, history };

const meta = {
    title: 'apps/app/Dashboard/ActiveUsersCard',
    component: ActiveUsersCard,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'The admin dashboard pairs current active user counts and shares with one rolling DAU, WAU and MAU snapshot per day of the selected period.',
            },
        },
    },
    args: { users: 241, activeUsers },
    render: (args) => (
        <div className="w-full max-w-3xl">
            <ActiveUsersCard {...args} />
        </div>
    ),
} satisfies Meta<typeof ActiveUsersCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SingleDay: Story = {
    args: { activeUsers: { ...activeUsers, history: history.slice(-1) } },
};
export const NoActivity: Story = {
    args: {
        users: 0,
        activeUsers: {
            daily: 0,
            weekly: 0,
            monthly: 0,
            history: history.map(({ date }) => ({
                date,
                daily: 0,
                weekly: 0,
                monthly: 0,
            })),
        },
    },
};
export const Narrow: Story = {
    render: (args) => (
        <div className="w-72">
            <ActiveUsersCard {...args} />
        </div>
    ),
};
