import { GameFlagsContext } from '@packages/game/GameFlagsContext';
import type { AdventReceipt } from '@packages/game/hooks/adventCampaignRequests';
import {
    getAdventSimulationCalendar,
    getAdventSimulationReceipt,
} from '@packages/game/hud/adventDateSimulation';
import { AdventCalendarScreen } from '@packages/game/modals/advent/AdventCalendarScreen';
import { createGameState, GameStateContext } from '@packages/game/useGameState';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useMemo, useState } from 'react';

function WinterAdventCalendarExample({
    night,
    narrow,
}: {
    night: boolean;
    narrow: boolean;
}) {
    const date = useMemo(
        () => new Date(`2026-12-12T${night ? '22' : '12'}:00:00+01:00`),
        [night],
    );
    const [store] = useState(() =>
        createGameState({
            appBaseUrl: '',
            dayNightCycleDisabled: false,
            freezeTime: date,
            isMock: true,
        }),
    );
    const [receipts, setReceipts] = useState<AdventReceipt[]>(() =>
        [1, 2, 3, 5, 6, 7, 9, 10, 11].flatMap((day) => {
            const openedAt = new Date(Date.UTC(2026, 11, day, 11));
            const opening = getAdventSimulationCalendar(openedAt, []);
            const receipt = getAdventSimulationReceipt(opening, day);
            return receipt ? [receipt] : [];
        }),
    );
    const [futureDay, setFutureDay] = useState<number | null>(null);
    const calendar = getAdventSimulationCalendar(date, receipts);

    useEffect(() => {
        store.getState().setFreezeTime(date);
    }, [date, store]);

    return (
        <GameStateContext.Provider value={store}>
            <GameFlagsContext.Provider
                value={{ enableAdventCalendarRedesignFlag: true }}
            >
                <div style={{ maxWidth: narrow ? 390 : 1080 }}>
                    <AdventCalendarScreen
                        calendar={calendar}
                        futureDay={futureDay}
                        isOpening={false}
                        onDayClick={({ day, status }) => {
                            setFutureDay(status === 'future' ? day : null);
                            if (status !== 'available') return;
                            const receipt = getAdventSimulationReceipt(
                                calendar,
                                day,
                            );
                            if (receipt)
                                setReceipts((current) => [...current, receipt]);
                        }}
                        openError={null}
                        simulated
                    />
                </div>
            </GameFlagsContext.Provider>
        </GameStateContext.Provider>
    );
}

const meta = {
    title: 'packages/game/hud/Zimski vrt advent calendar',
    component: WinterAdventCalendarExample,
    tags: ['autodocs'],
    args: { night: false, narrow: false },
    parameters: {
        docs: {
            description: {
                component:
                    'Garden Advent cards in chronological order, with simulated day availability and the frozen scene clock.',
            },
        },
    },
} satisfies Meta<typeof WinterAdventCalendarExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Day: Story = {};
export const MobileNight: Story = { args: { night: true, narrow: true } };
