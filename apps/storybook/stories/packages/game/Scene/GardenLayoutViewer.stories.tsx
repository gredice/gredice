import {
    GardenLayoutViewer,
    type PublicGardenStack,
} from '@gredice/game/layout-viewer';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

const stacks: PublicGardenStack[] = [];
for (let x = -4; x <= 4; x++) {
    for (let y = -3; y <= 5; y++) {
        const blocks = [
            { id: `grass-${x}-${y}`, name: 'Block_Grass', rotation: 0 },
        ];
        if (y === -1 && [-2, 0, 2].includes(x))
            blocks.push({ id: `bed-${x}`, name: 'Raised_Bed', rotation: 0 });
        stacks.push({ x, y, blocks });
    }
}
const bedNumbers = new Map([
    ['bed--2', '1'],
    ['bed-0', '2'],
    ['bed-2', '3'],
]);
const meta = {
    title: 'packages/game/Scene/GardenLayoutViewer',
    component: GardenLayoutViewer,
    decorators: [
        (Story) => (
            <div className="h-[80dvh]">
                <Story />
            </div>
        ),
    ],
    render: function FarmScene(args) {
        const [plan, setPlan] = useState(args.stacks);
        const [palette, setPalette] = useState(args.backgroundPalette);
        return (
            <GardenLayoutViewer
                {...args}
                stacks={plan}
                backgroundPalette={palette}
                onChange={(next, backgroundPalette) => {
                    setPalette(backgroundPalette);
                    setPlan(
                        next.map(({ position, blocks }) => ({
                            x: position.x,
                            y: position.z,
                            blocks,
                        })),
                    );
                    return true;
                }}
            />
        );
    },
    args: {
        farm: { id: 1, name: 'Farma', lat: 45, lon: 16 },
        stacks,
        bedNumbers,
        onChange: () => false,
        onUnavailable: () => {},
        editor: {
            beds: [
                { value: '1', label: 'Gredica 1', empty: false },
                { value: '2', label: 'Gredica 2 · prazna', empty: true },
                { value: '3', label: 'Gredica 3', empty: false },
            ],
        },
    },
} satisfies Meta<typeof GardenLayoutViewer>;

export default meta;
type Story = StoryObj<typeof meta>;
export const PhysicalBeds: Story = {};

export const Planted: Story = {
    args: {
        plants: {
            visuals: [
                {
                    id: 1,
                    name: 'Rajčica',
                    plantName: 'Rajčica',
                    latinName: 'Solanum lycopersicum',
                    seedingDistance: 30,
                    germinationWindowMax: null,
                    growthWindowMax: null,
                },
            ],
            garden: {
                id: 1,
                raisedBeds: [
                    {
                        id: 1,
                        blockId: 'bed--2',
                        status: 'active',
                        orientation: 'vertical',
                        fields: [0, 2, 4, 7, 9, 13, 16].map(
                            (positionIndex) => ({
                                id: positionIndex + 1,
                                active: true,
                                positionIndex,
                                plantSortId: 1,
                                plantStatus: 'ready',
                                plantSowDate: '2026-06-01T10:00:00Z',
                            }),
                        ),
                    },
                ],
            },
        },
    },
};
