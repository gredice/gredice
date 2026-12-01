'use client';

import {
    createContext,
    type PropsWithChildren,
    useContext,
    useState,
} from 'react';
import { useGameFlags } from '../GameFlagsContext';
import {
    type AdventReceipt,
    type AdventReminderPreferences,
    AdventRequestError,
    defaultAdventReminderPreferences,
} from '../hooks/adventCampaignRequests';
import { useGameState, useGameStateStore } from '../useGameState';
import {
    type AdventSimulationCalendar,
    type AdventSimulationScenario,
    getAdventSimulationCalendar,
    getAdventSimulationDate,
    getAdventSimulationReceipt,
} from './adventDateSimulation';

type AdventDateSimulation =
    | {
          active: true;
          calendar: AdventSimulationCalendar;
          calendarState: 'ready' | 'loading' | 'error';
          scenario: AdventSimulationScenario;
          setScenario: (scenario: AdventSimulationScenario) => void;
          retryCalendar: () => void;
          openingDay: number | null;
          reminderPreferences: AdventReminderPreferences;
          saveReminderPreferences: (
              preferences: AdventReminderPreferences,
          ) => void;
          openDay: (day: number) => Promise<AdventReceipt | null>;
      }
    | { active: false; calendar: null };

type SimulationSession = {
    receipts: AdventReceipt[];
    scenario: AdventSimulationScenario;
    openingDay: number | null;
    reminderPreferences: AdventReminderPreferences;
};

const inactiveSimulation: AdventDateSimulation = {
    active: false,
    calendar: null,
};
const AdventDateSimulationContext =
    createContext<AdventDateSimulation>(inactiveSimulation);

const previewDelay = () => new Promise((resolve) => setTimeout(resolve, 750));

export function AdventDateSimulationProvider({ children }: PropsWithChildren) {
    const flags = useGameFlags();
    const gameState = useGameStateStore();
    const date = useGameState((state) =>
        getAdventSimulationDate(flags, state.freezeTime),
    );
    const [session, setSession] = useState<SimulationSession | null>(null);

    // Keep progress while scrubbing the clock. Leaving simulation starts a new session.
    if (date && !session)
        setSession({
            receipts: [],
            scenario: 'calendar',
            openingDay: null,
            reminderPreferences: defaultAdventReminderPreferences,
        });
    if (!date && session) setSession(null);

    let simulation: AdventDateSimulation = inactiveSimulation;
    if (date && session) {
        const calendar = getAdventSimulationCalendar(date, session.receipts);
        const { scenario, openingDay } = session;
        const calendarState =
            scenario === 'loading'
                ? 'loading'
                : scenario === 'load-error'
                  ? 'error'
                  : 'ready';

        simulation = {
            active: true,
            calendar,
            calendarState,
            scenario,
            openingDay,
            reminderPreferences: session.reminderPreferences,
            saveReminderPreferences(preferences) {
                setSession(
                    (current) =>
                        current && {
                            ...current,
                            reminderPreferences: preferences,
                        },
                );
            },
            setScenario(nextScenario) {
                setSession(
                    (current) =>
                        current && {
                            ...current,
                            scenario: nextScenario,
                            openingDay: null,
                        },
                );
            },
            retryCalendar() {
                if (calendarState !== 'error') return;
                const loading: SimulationSession = {
                    ...session,
                    scenario: 'loading',
                };
                setSession(loading);
                void previewDelay().then(() => {
                    setSession((current) =>
                        current === loading
                            ? { ...current, scenario: 'calendar' }
                            : current,
                    );
                });
            },
            async openDay(day) {
                const currentDate = getAdventSimulationDate(
                    flags,
                    gameState.getState().freezeTime,
                );
                if (
                    calendarState !== 'ready' ||
                    openingDay !== null ||
                    currentDate?.getTime() !== date.getTime()
                )
                    return null;

                const receipt = getAdventSimulationReceipt(calendar, day);
                if (!receipt || session.receipts.includes(receipt))
                    return receipt;

                if (scenario === 'open-error') {
                    const pending = { ...session, openingDay: day };
                    setSession(pending);
                    await previewDelay();
                    setSession((current) =>
                        current === pending
                            ? {
                                  ...current,
                                  scenario: 'calendar',
                                  openingDay: null,
                              }
                            : current,
                    );
                    throw new AdventRequestError(
                        503,
                        'ADVENT_REWARD_UNAVAILABLE',
                    );
                }

                setSession((current) => {
                    if (current !== session) return current;
                    return {
                        ...current,
                        receipts: [...current.receipts, receipt],
                    };
                });
                return receipt;
            },
        };
    }

    return (
        <AdventDateSimulationContext.Provider value={simulation}>
            {children}
        </AdventDateSimulationContext.Provider>
    );
}

export function useAdventDateSimulation() {
    return useContext(AdventDateSimulationContext);
}
