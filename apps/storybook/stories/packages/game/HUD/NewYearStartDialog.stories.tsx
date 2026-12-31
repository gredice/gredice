import { NewYearStartDialog } from '@packages/game/newYear/hud/NewYearStartDialog';
import { createGameState, GameStateContext } from '@packages/game/useGameState';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

function NewYearStartDialogStory({
    busy = false,
    error = null,
    muted = false,
    rehearsal = false,
    used = false,
}: {
    busy?: boolean;
    error?: string | null;
    muted?: boolean;
    rehearsal?: boolean;
    used?: boolean;
}) {
    const [open, setOpen] = useState(true);
    const [store] = useState(() => {
        const created = createGameState({
            appBaseUrl: '',
            freezeTime: null,
            isMock: true,
            winterMode: 'summer',
        });
        created.getState().audio.setMasterMuted(muted);
        return created;
    });

    return (
        <GameStateContext.Provider value={store}>
            <div className="grid min-h-[620px] place-items-center bg-game-sky">
                <button onClick={() => setOpen(true)} type="button">
                    Otvori prozor
                </button>
                <NewYearStartDialog
                    busy={busy}
                    error={error}
                    locked={false}
                    onClose={() => setOpen(false)}
                    onOpenRecap={() => setOpen(false)}
                    onStart={() => setOpen(false)}
                    open={open}
                    rehearsal={rehearsal}
                    used={used}
                />
            </div>
        </GameStateContext.Provider>
    );
}

const meta = {
    title: 'packages/game/HUD/NewYearStartDialog',
    component: NewYearStartDialogStory,
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'Explains the New Year fireworks before they start. A person can start them once, so the dialog says so and stays open until the scene is loaded and the server agrees.',
            },
        },
    },
} satisfies Meta<typeof NewYearStartDialogStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const SoundOff: Story = { args: { muted: true } };
export const Rehearsal: Story = { args: { rehearsal: true } };
export const Preparing: Story = { args: { busy: true } };
export const Failed: Story = {
    args: {
        error: 'Vatromet nije krenuo, ali i dalje te čeka. Provjeri vezu i pokušaj ponovno.',
    },
};
export const StartedElsewhere: Story = { args: { used: true } };
