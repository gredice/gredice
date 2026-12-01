'use client';

import {
    createContext,
    type PropsWithChildren,
    useContext,
    useLayoutEffect,
    useRef,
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

type SimulationOpen = {
    kind: 'open';
    day: number;
    date: number;
    abort: AbortController;
};
type SimulationOperation = { kind: 'reload' } | SimulationOpen;

type SimulationSession = {
    id: symbol;
    receipts: AdventReceipt[];
    scenario: AdventSimulationScenario;
    operation: SimulationOperation | null;
    reminderPreferences: AdventReminderPreferences;
};

const inactiveSimulation: AdventDateSimulation = {
    active: false,
    calendar: null,
};
const AdventDateSimulationContext =
    createContext<AdventDateSimulation>(inactiveSimulation);

function previewDelay(signal?: AbortSignal) {
    return new Promise<boolean>((resolve) => {
        if (signal?.aborted) {
            resolve(false);
            return;
        }
        const timeout = setTimeout(() => {
            signal?.removeEventListener('abort', cancel);
            resolve(true);
        }, 750);
        function cancel() {
            clearTimeout(timeout);
            resolve(false);
        }
        signal?.addEventListener('abort', cancel, { once: true });
    });
}

export function AdventDateSimulationProvider({ children }: PropsWithChildren) {
    const flags = useGameFlags();
    const gameState = useGameStateStore();
    const date = useGameState((state) =>
        getAdventSimulationDate(flags, state.freezeTime),
    );
    const [session, setSession] = useState<SimulationSession | null>(null);
    const opening =
        session?.operation?.kind === 'open' ? session.operation : null;
    const activeOpening = useRef<SimulationOpen | null>(null);
    useLayoutEffect(() => {
        activeOpening.current = opening;
        return () => {
            activeOpening.current = null;
            opening?.abort.abort();
        };
    }, [opening]);

    // Keep progress while scrubbing the clock. Leaving simulation starts a new session.
    if (date && !session)
        setSession({
            id: Symbol(),
            receipts: [],
            scenario: 'calendar',
            operation: null,
            reminderPreferences: defaultAdventReminderPreferences,
        });
    if (!date && session) setSession(null);
    if (date && session && opening && opening.date !== date.getTime())
        setSession({ ...session, operation: null });

    let simulation: AdventDateSimulation = inactiveSimulation;
    if (date && session) {
        const calendar = getAdventSimulationCalendar(date, session.receipts);
        const { scenario } = session;
        const openingDay = opening?.day ?? null;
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
                setSession((current) =>
                    current?.id === session.id
                        ? { ...current, reminderPreferences: preferences }
                        : current,
                );
            },
            setScenario(nextScenario) {
                setSession((current) =>
                    current?.id === session.id
                        ? {
                              ...current,
                              scenario: nextScenario,
                              operation: null,
                          }
                        : current,
                );
            },
            retryCalendar() {
                if (calendarState !== 'error') return;
                const operation: SimulationOperation = { kind: 'reload' };
                setSession((current) =>
                    current?.id === session.id &&
                    current.scenario === 'load-error'
                        ? { ...current, scenario: 'loading', operation }
                        : current,
                );
                void previewDelay().then(() => {
                    setSession((current) =>
                        current?.operation === operation
                            ? {
                                  ...current,
                                  scenario: 'calendar',
                                  operation: null,
                              }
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
                    const operation: SimulationOpen = {
                        kind: 'open',
                        day,
                        date: date.getTime(),
                        abort: new AbortController(),
                    };
                    setSession((current) =>
                        current?.id === session.id &&
                        current.scenario === 'open-error' &&
                        current.operation === null
                            ? { ...current, operation }
                            : current,
                    );
                    const completed = await previewDelay(
                        operation.abort.signal,
                    );
                    if (
                        !completed ||
                        activeOpening.current !== operation ||
                        gameState.getState().freezeTime?.getTime() !==
                            operation.date
                    )
                        return null;

                    setSession((current) =>
                        current?.operation === operation
                            ? {
                                  ...current,
                                  scenario: 'calendar',
                                  operation: null,
                              }
                            : current,
                    );
                    throw new AdventRequestError(
                        503,
                        'ADVENT_REWARD_UNAVAILABLE',
                    );
                }

                setSession((current) => {
                    if (
                        current?.id !== session.id ||
                        current.scenario !== 'calendar' ||
                        current.receipts.some((opened) => opened.day === day)
                    )
                        return current;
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
