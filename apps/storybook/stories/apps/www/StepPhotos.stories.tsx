import { StepPhotos } from '@apps/www/components/shared/StepPhotos';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const blobOrigin = 'https://myegtvromcktt2y7.public.blob.vercel-storage.com';

const closeups = [
    {
        src: `${blobOrigin}/plants/plant-closeup-001-OgsXPDLObcprJVGx1lsaF4eeae1eov.jpg`,
        alt: 'Mlada biljka u podignutoj gredici',
    },
    {
        src: `${blobOrigin}/plants/plant-closeup-002-3mIj5S8iEa1qKDmhferRTomx0OZRMX.jpg`,
        alt: 'Detalj biljke u podignutoj gredici',
    },
    {
        src: `${blobOrigin}/plants/plant-closeup-003-wXZ0Wbe70URA2ZeqhtSYEsurNInBM3.jpg`,
        alt: 'Biljka u rastu u podignutoj gredici',
    },
];

const meta = {
    title: 'apps/www/Shared/StepPhotos',
    component: StepPhotos,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'StepPhotos is the photo row beside the copy of a timeline step on the raised bed and sowing pages: two photos render square, three render as portraits.',
            },
        },
    },
    args: { photos: closeups },
    render: (args) => (
        <div className="w-[min(34rem,90vw)]">
            <StepPhotos {...args} />
        </div>
    ),
} satisfies Meta<typeof StepPhotos>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ThreePortraits: Story = {};

export const TwoSquares: Story = {
    args: { photos: closeups.slice(0, 2) },
};
