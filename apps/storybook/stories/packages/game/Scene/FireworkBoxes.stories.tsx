import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FireworkBoxesFixture } from '../../../../../../packages/game/tests/FireworkBoxesFixture';

const meta = {
    title: 'packages/game/Scene/FireworkBoxes',
    component: FireworkBoxesFixture,
} satisfies Meta<typeof FireworkBoxesFixture>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Day: Story = {};
export const Night: Story = { args: { time: 'night' } };
export const Snow: Story = { args: { snow: 12 } };
export const Lit: Story = { args: { lit: true } };
export const LitAtNight: Story = { args: { lit: true, time: 'night' } };
export const OneBox: Story = {
    args: { boxes: ['FireworkBoxFinale'], lit: true, zoom: 220 },
};
