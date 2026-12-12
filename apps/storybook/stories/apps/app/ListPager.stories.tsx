import { ListPager } from '@apps/app/components/admin/ListPager';
import { KnownPages } from '@apps/app/src/KnownPages';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Admin/ListPager',
    component: ListPager,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Finance and feedback pages keep the current search and filters when moving to adjacent results.',
            },
        },
    },
    args: {
        path: KnownPages.Transactions,
        query: { page: 2, q: 'Ana', status: 'completed', from: 'last-30-days' },
        hasNext: true,
    },
} satisfies Meta<typeof ListPager>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const FirstPage: Story = {
    args: { query: { page: 1 } },
};
export const LastPageOnPhone: Story = {
    args: {
        path: KnownPages.Feedback,
        query: { page: 12, score: '-1' },
        hasNext: false,
    },
    render: (args) => (
        <div className="w-[min(20rem,calc(100vw-5rem))]">
            <ListPager {...args} />
        </div>
    ),
};
