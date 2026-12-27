import {
    PublicHeader,
    publicCurrentUserQueryKey,
} from '@gredice/ui/PublicChrome';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const apiBasePath = '/storybook/public-header';
const queryClient = new QueryClient();
queryClient.setQueryData(publicCurrentUserQueryKey(apiBasePath), null);

const meta = {
    title: 'packages/ui/Public Chrome/PublicHeader',
    component: PublicHeader,
    tags: ['autodocs'],
    args: { apiBasePath, linkMode: 'relative' },
    parameters: {
        layout: 'fullscreen',
        docs: {
            story: { inline: false, height: '320px' },
            description: {
                component:
                    'The main site uses client navigation for its own pages. News uses document links in the header to cross applications and return to the archive.',
            },
        },
    },
    decorators: [
        (Story) => (
            <QueryClientProvider client={queryClient}>
                <Story />
            </QueryClientProvider>
        ),
    ],
} satisfies Meta<typeof PublicHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MainSite: Story = {};
export const News: Story = { args: { linkMode: 'www-origin' } };
