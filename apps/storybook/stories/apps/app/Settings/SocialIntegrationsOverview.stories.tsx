import { SocialIntegrationsOverview } from '@apps/app/app/admin/settings/integrations/social/_components/SocialIntegrationsOverview';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Settings/SocialIntegrationsOverview',
    component: SocialIntegrationsOverview,
    parameters: { layout: 'padded' },
    args: { accounts: [] },
    decorators: [
        (Story) => (
            <div className="max-w-4xl">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof SocialIntegrationsOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Available: Story = {};

export const MultipleAccounts: Story = {
    args: {
        accounts: [
            {
                id: 1,
                provider: 'instagram',
                providerAccountKey: 'brand-main',
                label: 'Gredice',
                status: 'active',
            },
            {
                id: 2,
                provider: 'instagram',
                providerAccountKey: 'garden',
                label: 'Vrt',
                status: 'needs_reauth',
            },
            {
                id: 3,
                provider: 'linkedin',
                providerAccountKey:
                    'urn:li:organization:1234567890123456789012345678901234567890',
                label: 'Gredice',
                status: 'disabled',
            },
        ],
    },
};

export const Narrow: Story = {
    ...MultipleAccounts,
    decorators: [
        (Story) => (
            <div className="w-full max-w-xs">
                <Story />
            </div>
        ),
    ],
};
