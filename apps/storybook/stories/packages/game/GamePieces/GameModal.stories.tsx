import { WoodenSignPreview } from '@packages/game/modals/woodenSign/WoodenSignPreview';
import { GameModal } from '@packages/game/shared-ui/game-modal';
import { GameCandyButton } from '@packages/game/shared-ui/game-pieces/GamePieces';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

function FramelessSignModal({ saving }: { saving: boolean }) {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('DOBRO\nDOŠLI!!');

    return (
        <GameModal
            description="Upiši tekst koji će se prikazati na drvenom natpisu u vrtu."
            frameless
            onOpenChange={setOpen}
            open={open}
            title="Uredi drveni natpis"
            trigger={<GameCandyButton>Uredi natpis</GameCandyButton>}
        >
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    setOpen(false);
                }}
            >
                <WoodenSignPreview
                    onCancel={() => setOpen(false)}
                    onChange={setMessage}
                    saving={saving}
                    value={message}
                />
            </form>
        </GameModal>
    );
}

const meta = {
    title: 'packages/game/Game Pieces/GameModal',
    component: FramelessSignModal,
    tags: ['autodocs'],
    args: { saving: false },
    parameters: {
        docs: {
            description: {
                component:
                    'With `frameless`, GameModal drops its card, header and close button and leaves only the piece it holds over a lightly dimmed garden. The piece brings its own cancel and confirm buttons; the title and description stay for screen readers, and Escape or a press outside still close it.',
            },
        },
    },
} satisfies Meta<typeof FramelessSignModal>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A game piece edited in place: the wooden sign. */
export const Frameless: Story = {
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Uredi natpis',
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Uredi drveni natpis' });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(within(dialog).getAllByRole('button')).toHaveLength(2);
    },
};

/** While the piece saves, its confirm button holds a spinner. */
export const FramelessSaving: Story = {
    args: { saving: true },
    play: Frameless.play,
};
