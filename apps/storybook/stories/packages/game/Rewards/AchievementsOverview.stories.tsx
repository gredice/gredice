import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';
import { AchievementCollectionShowcase } from '../../../../../../packages/game/src/shared-ui/achievements/AchievementCollection.fixture';

const meta = {
    title: 'packages/game/Rewards/AchievementsOverview',
    component: AchievementCollectionShowcase,
    tags: ['autodocs'],
    parameters: { layout: 'fullscreen' },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvasElement.querySelectorAll('[data-achievement-family]'),
        ).toHaveLength(8);
        await userEvent.click(canvas.getByRole('button', { name: /^Sadnja/ }));
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Sadnja' });
        await expect(
            dialog.querySelectorAll('[data-achievement-level]'),
        ).toHaveLength(9);
        await userEvent.keyboard('{Escape}');
    },
} satisfies Meta<typeof AchievementCollectionShowcase>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Experienced: Story = {};
export const Starter: Story = { args: { state: 'starter' } };
export const Empty: Story = { args: { state: 'empty' } };
export const Complete: Story = { args: { state: 'complete' } };
export const Dark: Story = { args: { dark: true } };
// The section in a game modal, with the guide on its help medallion.
export const WithGuide: Story = {
    args: { showGuide: true },
    play: async ({ canvasElement }) => {
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Postignuća' });
        await expect(
            within(dialog).getByRole('link', {
                name: /Vodič kroz sva postignuća/,
            }),
        ).toHaveAttribute('href', 'https://www.gredice.com/postignuca');
    },
};

export const LiveProgress: Story = { args: { state: 'progress' } };
export const LiveProgressDark: Story = {
    args: { state: 'progress', dark: true },
};
export const ProgressUnavailable: Story = {
    args: { state: 'progress', activity: null },
};
