import { NewYearShowHud } from '@packages/game/newYear/hud/NewYearShowHud';
import { getNewYearShowStore } from '@packages/game/newYear/newYearShowStore';
import { newYearArrivalSeconds } from '@packages/game/newYear/newYearShowTimeline';
import { createGameState, GameStateContext } from '@packages/game/useGameState';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useState } from 'react';

function NewYearShowHudStory({
    running = false,
    startAtSeconds,
}: {
    /** Moves the show along like the 3D scene does. */
    running?: boolean;
    startAtSeconds: number;
}) {
    const [store] = useState(() => {
        const created = createGameState({
            appBaseUrl: '',
            freezeTime: null,
            isMock: true,
            winterMode: 'summer',
        });
        getNewYearShowStore(created).getState().start({ startAtSeconds });
        return created;
    });

    useEffect(() => {
        if (!running) return;
        const startedAt = performance.now();
        const interval = window.setInterval(() => {
            getNewYearShowStore(store)
                .getState()
                .advanceTo(
                    startAtSeconds + (performance.now() - startedAt) / 1000,
                );
        }, 50);
        return () => window.clearInterval(interval);
    }, [running, startAtSeconds, store]);

    return (
        <GameStateContext.Provider value={store}>
            {/* The transform keeps the full-screen HUD inside this frame. */}
            <div className="relative h-[560px] w-full transform-gpu overflow-hidden bg-linear-to-b from-[#0d0b2b] via-[#1b1840] to-[#2c2a5e]">
                <NewYearShowHud />
            </div>
        </GameStateContext.Provider>
    );
}

const meta = {
    title: 'packages/game/HUD/NewYearShowHud',
    component: NewYearShowHudStory,
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'The HUD of the New Year fireworks: looking around, the countdown, the greeting and the way out, over a night sky.',
            },
        },
    },
} satisfies Meta<typeof NewYearShowHudStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Arrival: Story = { args: { startAtSeconds: 1 } };
export const Countdown: Story = {
    args: { startAtSeconds: newYearArrivalSeconds + 0.5 },
};
export const CountdownToGreeting: Story = {
    args: { running: true, startAtSeconds: newYearArrivalSeconds - 1 },
};
