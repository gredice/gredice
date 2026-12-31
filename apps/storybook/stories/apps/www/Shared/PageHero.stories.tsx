import { PageHero } from '@apps/www/components/shared/PageHero';
import { PublicGardenIllustration } from '@apps/www/components/visuals/PublicGardenIllustration';
import { Truck } from '@gredice/ui/icons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/www/Shared/PageHero',
    component: PageHero,
    tags: ['autodocs'],
    parameters: { layout: 'fullscreen' },
    args: {
        chip: 'Dostava povrća Zagreb',
        chipIcon: <Truck aria-hidden />,
        title: 'Dostava svježeg povrća u Zagrebu',
        description:
            'Odaberi biljke za svoju gredicu i naruči berbu kad plodovi budu spremni.',
        secondaryAction: {
            href: '/dostava',
            label: 'Provjeri pravila dostave',
        },
        children: (
            <PublicGardenIllustration
                kind="delivery"
                size={400}
                className="mx-auto w-full max-w-sm"
            />
        ),
    },
    render: (args) => (
        <div className="mx-auto max-w-7xl p-4 sm:p-6">
            <PageHero {...args} />
        </div>
    ),
} satisfies Meta<typeof PageHero>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Garden: Story = {};
export const CustomAction: Story = {
    args: {
        primaryAction: { href: '/dostava/termini', label: 'Pogledaj termine' },
    },
};
