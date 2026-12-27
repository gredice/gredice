import { PageNav } from '@gredice/ui/Nav';
import { Typography } from '@gredice/ui/Typography';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'packages/ui/Navigation/PageNav',
    component: PageNav,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'PageNav provides the floating public-site navigation shell with glass treatment, mobile menu state, links, and children props. It keeps navigation controls inside device safe-area insets when a consuming app enables an edge-to-edge viewport.',
            },
        },
    },
    args: {
        logo: <Typography semiBold>Gredice</Typography>,
        links: [
            { href: '/', text: 'Gredica' },
            { href: '/', text: 'Biljke' },
            { href: '/', text: 'Radnje' },
        ],
    },
    render: (args) => (
        <div className="min-h-[32rem] bg-muted/30 pt-24">
            <PageNav {...args}>
                <Typography level="body3" secondary>
                    Akcija
                </Typography>
            </PageNav>
        </div>
    ),
} satisfies Meta<typeof PageNav>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NewsLogo: Story = {
    args: {
        logoHref: 'https://www.gredice.com/',
        logoNavigation: 'document',
    },
    parameters: {
        docs: {
            description: {
                story: 'The News logo opens the main site with a document request so the News router leaves the link alone.',
            },
        },
    },
};
