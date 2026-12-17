import { GardenLoadingProgressBar } from '@packages/game/indicators/GardenLoadingProgressBar';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const subscribeToNoChanges = () => () => undefined;

const meta = {
    title: 'packages/game/Scene/GardenLoadingProgressBar',
    component: GardenLoadingProgressBar,
    tags: ['autodocs'],
    decorators: [
        (Story) => (
            <div className="grid min-h-32 min-w-64 place-items-center rounded-lg bg-game-sky p-4">
                <Story />
            </div>
        ),
    ],
    parameters: {
        docs: {
            description: {
                component:
                    'The Garden loader estimates progress through startup, data, model decoding and the first full draw.',
            },
        },
    },
    args: { stage: 'runtime' },
} satisfies Meta<typeof GardenLoadingProgressBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Starting: Story = {};
export const LoadingGarden: Story = { args: { stage: 'garden' } };
export const DecodingModels: Story = {
    args: {
        stage: {
            subscribeToLoadingProgress: subscribeToNoChanges,
            getModelProgress: () => 0.5,
        },
    },
};
export const PreparingView: Story = {
    args: {
        stage: {
            subscribeToLoadingProgress: subscribeToNoChanges,
            getModelProgress: () => 1,
        },
    },
};
