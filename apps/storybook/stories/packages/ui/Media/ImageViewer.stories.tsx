import { ImageViewer } from '@gredice/ui/ImageViewer';
import { sunflowerSadMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { within } from 'storybook/test';

const largeImageSvg = encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="3000" viewBox="0 0 4000 3000"><rect width="4000" height="3000" fill="#2f7d46"/><circle cx="2000" cy="1500" r="900" fill="#f7d04a"/><text x="2000" y="1540" text-anchor="middle" font-size="240" font-family="Arial" fill="#1f2937">4000 x 3000</text></svg>',
);
const largeImageSrc = `data:image/svg+xml,${largeImageSvg}`;

const meta = {
    title: 'packages/ui/Media/ImageViewer',
    component: ImageViewer,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'ImageViewer renders an image preview that opens a fit-to-screen viewer while preserving alt text and preview dimensions.',
            },
        },
    },
    args: {
        src:
            typeof sunflowerSadMascotArtwork === 'string'
                ? sunflowerSadMascotArtwork
                : sunflowerSadMascotArtwork.src,
        alt: 'Sunflower',
        previewWidth: 300,
        previewHeight: 300,
        previewAs: 'button',
    },
} satisfies Meta<typeof ImageViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SmallPreview: Story = {
    args: {
        previewWidth: 120,
        previewHeight: 120,
    },
};

export const LargeImage: Story = {
    args: {
        src: largeImageSrc,
        alt: 'Large garden image',
    },
};

export const ZoomedGardenPhoto: Story = {
    args: {
        src: '/operation-photos/gredica.jpg',
        alt: 'Fotografiranje gredice',
    },
    play: async ({ canvas, canvasElement, userEvent }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /Otvori sliku/ }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Pregled slike' });
        const viewer = within(dialog);
        await viewer.getByRole<HTMLImageElement>('img').decode();
        const zoomIn = viewer.getByRole('button', { name: 'Uvećaj sliku' });
        await userEvent.click(zoomIn);
        await userEvent.click(zoomIn);
    },
};

export const AsDiv: Story = {
    args: {
        previewAs: 'div',
    },
    render: (args) => (
        <button type="button" className="border rounded-lg p-2">
            <ImageViewer {...args} />
        </button>
    ),
};
