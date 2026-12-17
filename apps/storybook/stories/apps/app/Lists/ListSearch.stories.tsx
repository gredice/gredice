import { MemberListTools } from '@apps/app/app/admin/users/MemberListTools';
import { ListSearch } from '@apps/app/components/admin/ListSearch';
import { TimeFilter } from '@apps/app/components/shared/filters/TimeFilter';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Lists/ListSearch',
    component: ListSearch,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Admin list search keeps the current filters and returns to the first page when a user submits a new query.',
            },
        },
    },
    args: { placeholder: 'Ime, korisničko ime ili ID' },
} satisfies Meta<typeof ListSearch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Accounts: Story = {};
export const Period: Story = {
    render: (args) => (
        <div className="flex w-[min(20rem,calc(100vw-5rem))] flex-col gap-3">
            <ListSearch {...args} />
            <TimeFilter />
        </div>
    ),
    parameters: {
        nextjs: {
            navigation: {
                pathname: '/admin/accounts',
                query: { q: 'Ana', from: '2026-10-01..2026-10-07' },
            },
        },
    },
};

const accountFilters = { q: 'Đurđa', role: 'farmer', from: 'last-30-days' };

export const FilteredAccounts: Story = {
    render: () => (
        <div className="w-[min(22rem,calc(100vw-5rem))]">
            <MemberListTools
                accounts
                query={accountFilters}
                visible={0}
                matches={2}
            />
        </div>
    ),
    parameters: {
        nextjs: {
            navigation: { pathname: '/admin/accounts', query: accountFilters },
        },
    },
};
