import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { RaisedBedFieldsGridFixture } from '../../../../../../packages/ui/src/raisedBeds/RaisedBedFieldsGrid.fixture';

const meta = {
    title: 'packages/ui/Garden/RaisedBedFieldsGrid',
    component: RaisedBedFieldsGridFixture,
    parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof RaisedBedFieldsGridFixture>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MixedPlantings: Story = {};

export const Mobile: Story = {
    globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const CompactFarm: Story = { args: { compact: true } };
export const CompactFarmMobile: Story = {
    args: { compact: true },
    globals: { viewport: { value: 'mobile1', isRotated: false } },
};
