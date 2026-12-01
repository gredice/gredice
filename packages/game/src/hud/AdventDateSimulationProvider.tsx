'use client';

import {
    createContext,
    type PropsWithChildren,
    useContext,
    useState,
} from 'react';
import { useGameFlags } from '../GameFlagsContext';
import type { AdventReceipt } from '../hooks/adventCampaignRequests';
import { useGameState, useGameStateStore } from '../useGameState';
import {
    type AdventSimulationCalendar,
    getAdventSimulationCalendar,
    getAdventSimulationDate,
    getAdventSimulationReceipt,
} from './adventDateSimulation';

type AdventDateSimulation =
    | {
          active: true;
          calendar: AdventSimulationCalendar;
          openDay: (day: number) => AdventReceipt | null;
      }
    | { active: false; calendar: null };

const inactiveSimulation: AdventDateSimulation = {
    active: false,
    calendar: null,
};
const AdventDateSimulationContext =
    createContext<AdventDateSimulation>(inactiveSimulation);

export function AdventDateSimulationProvider({ children }: PropsWithChildren) {
    const flags = useGameFlags();
    const gameState = useGameStateStore();
    const date = useGameState((state) =>
        getAdventSimulationDate(flags, state.freezeTime),
    );
    const [receipts, setReceipts] = useState<AdventReceipt[] | null>(null);

    // Keep progress while scrubbing the clock. Leaving simulation starts a new session.
    if (date && !receipts) setReceipts([]);
    if (!date && receipts) setReceipts(null);

    const calendar =
        date && receipts ? getAdventSimulationCalendar(date, receipts) : null;

    function openDay(day: number) {
        const currentDate = getAdventSimulationDate(
            flags,
            gameState.getState().freezeTime,
        );
        if (!calendar || currentDate?.getTime() !== date?.getTime())
            return null;

        const receipt = getAdventSimulationReceipt(calendar, day);
        if (receipt) {
            setReceipts((current) => {
                if (!current || current.some((entry) => entry.day === day))
                    return current;
                return [...current, receipt];
            });
        }
        return receipt;
    }

    return (
        <AdventDateSimulationContext.Provider
            value={
                calendar
                    ? { active: true, calendar, openDay }
                    : inactiveSimulation
            }
        >
            {children}
        </AdventDateSimulationContext.Provider>
    );
}

export function useAdventDateSimulation() {
    return useContext(AdventDateSimulationContext);
}
