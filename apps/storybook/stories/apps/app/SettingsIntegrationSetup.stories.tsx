import { SocialDestinationStep } from '@apps/app/app/admin/settings/integrations/social/_components/SocialDestinationStep';
import type { socialProviderSetupGuides } from '@apps/app/src/social/providers/setupGuide';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

function DestinationStep({
    provider,
    initialValue,
}: {
    provider: keyof typeof socialProviderSetupGuides;
    initialValue: string;
}) {
    const [viaBuffer, setViaBuffer] = useState(
        initialValue.startsWith('buffer:'),
    );
    const [values, setValues] = useState({
        defaultDestination: initialValue,
        allowedDestinations: '',
    });
    return (
        <div className="@container/account max-w-2xl rounded-lg border bg-card wrap-anywhere">
            <SocialDestinationStep
                viaBuffer={viaBuffer}
                switchRoute={(buffer) => {
                    setViaBuffer(buffer);
                    setValues({
                        defaultDestination: '',
                        allowedDestinations: '',
                    });
                }}
                provider={provider}
                values={values}
                onChange={(patch) =>
                    setValues((current) => ({ ...current, ...patch }))
                }
            />
        </div>
    );
}

const meta = {
    title: 'apps/app/Admin/Settings/Integration setup',
    component: DestinationStep,
    tags: ['autodocs'],
    parameters: {
        layout: 'padded',
        docs: {
            description: {
                component:
                    'Admins choose where to publish using the identifiers and controls specific to each platform.',
            },
        },
    },
    args: { provider: 'linkedin', initialValue: '' },
    render: (args) => (
        <DestinationStep key={args.provider + args.initialValue} {...args} />
    ),
} satisfies Meta<typeof DestinationStep>;

export default meta;
type Story = StoryObj<typeof meta>;
export const LinkedIn: Story = {};
export const LinkedInPerson: Story = {
    args: { initialValue: 'urn:li:person:abc123' },
};
export const GoogleBusiness: Story = {
    args: {
        provider: 'google_business',
        initialValue: 'accounts/123/locations/456',
    },
};
export const Instagram: Story = {
    args: { provider: 'instagram', initialValue: '@gredice' },
};
export const Facebook: Story = {
    args: { provider: 'facebook', initialValue: '1234567890' },
};
export const WhatsApp: Story = {
    args: { provider: 'whatsapp', initialValue: '+385 91 123 4567' },
    decorators: [
        (Story) => (
            <div className="w-full max-w-xs">
                <Story />
            </div>
        ),
    ],
};
export const Threads: Story = {
    args: { provider: 'threads', initialValue: 'me' },
};
export const Reddit: Story = {
    args: {
        provider: 'reddit',
        initialValue: 'https://www.reddit.com/r/gardening/',
    },
};
export const TikTok: Story = {
    args: { provider: 'tiktok', initialValue: '@gredice' },
};
export const X: Story = {
    args: { provider: 'x', initialValue: 'https://x.com/gredice' },
};

export const InstagramBuffer: Story = {
    args: {
        provider: 'instagram',
        initialValue: 'buffer:1234567890abcdef12345678',
    },
};
