import { Logotype } from '@gredice/ui/PublicChrome';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect } from 'storybook/test';

const meta = {
    title: 'packages/ui/Public Chrome/Logotype',
    component: Logotype,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'The public website Logotype renders the Gredice brand mark for headers, footers, and marketing surfaces.',
            },
        },
    },
    args: {
        className: 'h-12 w-auto',
    },
} satisfies Meta<typeof Logotype>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ExternalAsset: Story = {
    args: {
        external: true,
        'aria-label': 'Gredice',
        className: 'h-[38px] w-[128px] sm:w-[140px] md:max-lg:w-[112px]',
    },
    play: async ({ canvas }) => {
        const logo = canvas.getByLabelText('Gredice');
        // The outer SVG must mask the brand colour in WebKit.
        await expect(getComputedStyle(logo).maskImage).toMatch(/^url\(/u);
    },
};

export const ExternalFooter: Story = {
    args: { external: true, className: 'h-auto w-[210px] max-w-full' },
};
