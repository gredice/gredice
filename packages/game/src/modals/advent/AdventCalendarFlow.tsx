'use client';

import { GameBellIcon, GameGiftIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useGameFlags } from '../../GameFlagsContext';
import {
    type AdventCalendar,
    type AdventCalendarDay,
    type AdventReceipt,
    AdventRequestError,
    isAdventOpenUncertain,
} from '../../hooks/adventCampaignRequests';
import {
    gameSwapClassName,
    gameSwapFrameClassName,
} from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import {
    getAdventDecorationProgress,
    getAdventGiftHistory,
    getAdventRewardSummary,
} from '../../utils/adventGiftHistory';
import { AdventAlreadyOpenedScreen } from './AdventAlreadyOpenedScreen';
import { AdventAwardScreen } from './AdventAwardScreen';
import { AdventCalendarScreen } from './AdventCalendarScreen';
import { AdventGiftCollection } from './AdventGiftCollection';
import { AdventMissedDayScreen } from './AdventMissedDayScreen';
import { AdventWelcomeScreen } from './AdventWelcomeScreen';
import { LiveAdventGiftCollection } from './LiveAdventGiftCollection';

type AdventScreen =
    | { kind: 'welcome' | 'calendar' | 'collection' | 'reminders' }
    | { kind: 'award'; receipt: AdventReceipt; index: number }
    | { kind: 'missed'; day: number }
    | { kind: 'opened'; receipt: AdventReceipt; origin?: 'collection' };

type AdventCalendarFlowProps = {
    calendar: AdventCalendar;
    openDay: (input: {
        day: number;
        verifyFirst?: boolean;
    }) => Promise<{ receipt: AdventReceipt } | null>;
    isOpening?: boolean;
    refreshFailed?: boolean;
    refresh?: () => void;
    simulated?: boolean;
    onClose?: () => void;
    reminderSettings?: ReactNode;
};

export function AdventCalendarFlow({
    calendar,
    openDay,
    isOpening = false,
    refreshFailed = false,
    refresh,
    simulated = false,
    onClose,
    reminderSettings,
}: AdventCalendarFlowProps) {
    const { enableAdventCalendarRedesignFlag: redesign } = useGameFlags();
    const [screen, setScreen] = useState<AdventScreen>(() => ({
        kind:
            calendar.campaign.status === 'active' &&
            calendar.openedCount === 0 &&
            calendar.finalReward.status === 'eligible'
                ? 'welcome'
                : 'calendar',
    }));
    const [futureDay, setFutureDay] = useState<number | null>(null);
    const [failedDay, setFailedDay] = useState<number | null>(null);
    const [openError, setOpenError] = useState<string | null>(null);
    const [focusDay, setFocusDay] = useState<number | null>(null);
    const [openingDay, setOpeningDay] = useState<number | null>(null);
    const opening = useRef(false);
    const detailRef = useRef<HTMLElement>(null);
    const reminderTrigger = useRef<HTMLButtonElement>(null);
    const restoreReminderFocus = useRef(false);
    const welcomeShown =
        screen.kind === 'welcome' &&
        calendar.campaign.status === 'active' &&
        calendar.finalReward.status === 'eligible';
    const calendarShown =
        !welcomeShown &&
        (screen.kind === 'calendar' || screen.kind === 'welcome');
    // The doors pop in when the calendar first shows. Coming back to it
    // from an award or the gift collection, the board is simply there and
    // only what changed moves.
    const [calendarVisited, setCalendarVisited] = useState(calendarShown);
    const [boardSettled, setBoardSettled] = useState(false);
    if (calendarShown && !calendarVisited) setCalendarVisited(true);
    if (!calendarShown && calendarVisited && !boardSettled) {
        setBoardSettled(true);
    }
    // The opened count the board last showed, so the progress fills on
    // from there. It is updated after the board commits.
    const [boardOpenedCount, setBoardOpenedCount] = useState<number | null>(
        null,
    );
    useEffect(() => {
        if (calendarShown) setBoardOpenedCount(calendar.openedCount);
    }, [calendarShown, calendar.openedCount]);

    useEffect(() => {
        if (screen.kind === 'calendar' || screen.kind === 'welcome') {
            if (restoreReminderFocus.current) reminderTrigger.current?.focus();
            restoreReminderFocus.current = false;
            return;
        }
        detailRef.current?.focus({ preventScroll: true });
    }, [screen]);

    function returnToCalendar(day?: number | null) {
        setFocusDay(day ?? null);
        setScreen({ kind: 'calendar' });
    }

    function showGiftCollection() {
        setScreen({ kind: 'collection' });
    }

    async function openReward(day: number, verifyFirst = false) {
        if (opening.current) return;
        opening.current = true;
        setOpeningDay(day);
        setFutureDay(null);
        setFailedDay(null);
        setOpenError(null);

        try {
            const result = await openDay({ day, verifyFirst });
            if (!result) return;
            const { receipt } = result;
            setScreen(
                receipt.rewards.length > 0
                    ? { kind: 'award', receipt, index: 0 }
                    : { kind: 'opened', receipt },
            );
        } catch (error) {
            if (isAdventOpenUncertain(error)) {
                setFailedDay(day);
                setOpenError('Potvrda nagrade nije stigla. Provjeri ponovno.');
            } else if (
                error instanceof AdventRequestError &&
                error.code === 'ADVENT_DAY_UNAVAILABLE'
            ) {
                setOpenError('Ovaj dan više nije dostupan za otvaranje.');
            } else if (
                error instanceof AdventRequestError &&
                error.code === 'ADVENT_REWARD_UNAVAILABLE'
            ) {
                setFailedDay(day);
                setOpenError(
                    'Nagrada je privremeno nedostupna. Pokušaj ponovno.',
                );
            } else {
                setOpenError('Nagradu trenutačno nije moguće otvoriti.');
            }
        } finally {
            opening.current = false;
            setOpeningDay(null);
        }
    }

    function handleDayClick(day: AdventCalendarDay) {
        setFutureDay(null);
        switch (day.status) {
            case 'opened':
                if (day.receipt)
                    setScreen({ kind: 'opened', receipt: day.receipt });
                break;
            case 'missed':
                setScreen({ kind: 'missed', day: day.day });
                break;
            case 'future':
                setFutureDay(day.day);
                break;
            case 'available':
                if (!refreshFailed)
                    void openReward(day.day, failedDay === day.day);
                break;
        }
    }

    if (welcomeShown) {
        return (
            <AdventWelcomeScreen
                rulesUrl={calendar.campaign.rulesUrl}
                privacyUrl={calendar.campaign.privacyUrl}
                simulated={simulated}
                onContinue={() => returnToCalendar()}
            />
        );
    }

    if (screen.kind === 'calendar' || screen.kind === 'welcome') {
        return (
            <AdventCalendarScreen
                calendar={calendar}
                simulated={simulated}
                onDayClick={handleDayClick}
                isOpening={isOpening}
                futureDay={futureDay}
                focusDay={focusDay}
                openingDay={isOpening ? openingDay : null}
                boardSettled={boardSettled}
                previousOpenedCount={boardOpenedCount}
                retryDay={failedDay}
                openError={openError}
                retryOpen={
                    failedDay === null
                        ? undefined
                        : () => void openReward(failedDay, true)
                }
                refresh={refreshFailed ? refresh : undefined}
                actions={
                    redesign || reminderSettings ? (
                        <div className="flex flex-wrap gap-2">
                            {redesign && (
                                <GameCandyButton
                                    className="grow sm:grow-0"
                                    tone="cream"
                                    startDecorator={
                                        <GameGiftIcon
                                            aria-hidden
                                            className="size-6 shrink-0"
                                        />
                                    }
                                    onClick={showGiftCollection}
                                >
                                    Moji adventski pokloni
                                </GameCandyButton>
                            )}
                            {reminderSettings && (
                                <GameCandyButton
                                    ref={reminderTrigger}
                                    className={
                                        redesign ? 'grow sm:grow-0' : undefined
                                    }
                                    tone={redesign ? 'cream' : 'grass'}
                                    size={redesign ? 'md' : 'sm'}
                                    startDecorator={
                                        redesign ? (
                                            <GameBellIcon
                                                aria-hidden
                                                className="size-6 shrink-0"
                                            />
                                        ) : undefined
                                    }
                                    onClick={() =>
                                        setScreen({ kind: 'reminders' })
                                    }
                                >
                                    Podsjetnici
                                </GameCandyButton>
                            )}
                        </div>
                    ) : undefined
                }
            />
        );
    }

    let detail: ReactNode;
    switch (screen.kind) {
        case 'award':
            // The next award of the same door slides in after the first.
            detail = (
                <div
                    className={cx(screen.index > 0 && gameSwapClassName)}
                    key={`award-${screen.index}`}
                >
                    <AdventAwardScreen
                        receipt={screen.receipt}
                        index={screen.index}
                        timeZone={calendar.campaign.timeZone}
                        nextOpensAt={calendar.campaign.nextOpensAt}
                        simulated={simulated}
                        showDestination={Boolean(redesign && !simulated)}
                        finalRewardEarned={
                            calendar.finalReward.status === 'earned'
                        }
                        onContinue={() => {
                            if (
                                screen.index + 1 <
                                screen.receipt.rewards.length
                            ) {
                                setScreen({
                                    ...screen,
                                    index: screen.index + 1,
                                });
                            } else {
                                returnToCalendar(screen.receipt.day);
                            }
                        }}
                    />
                </div>
            );
            break;
        case 'opened':
            detail = (
                <AdventAlreadyOpenedScreen
                    receipt={screen.receipt}
                    timeZone={calendar.campaign.timeZone}
                    simulated={simulated}
                    showDestination={Boolean(redesign && !simulated)}
                    backLabel={
                        screen.origin === 'collection'
                            ? 'Natrag na poklone'
                            : undefined
                    }
                    onClose={
                        screen.origin === 'collection'
                            ? showGiftCollection
                            : () => returnToCalendar(screen.receipt.day)
                    }
                />
            );
            break;
        case 'missed':
            detail = (
                <AdventMissedDayScreen
                    day={screen.day}
                    today={calendar.campaign.today}
                    onClose={() =>
                        returnToCalendar(calendar.campaign.today ?? screen.day)
                    }
                />
            );
            break;
        case 'collection': {
            const receipts = getAdventGiftHistory(calendar);
            const collectionProps = {
                receipts,
                onBack: () => returnToCalendar(),
                onOpenReceipt: (receipt: AdventReceipt) =>
                    setScreen({
                        kind: 'opened',
                        receipt,
                        origin: 'collection',
                    }),
            };
            detail = simulated ? (
                <AdventGiftCollection
                    {...collectionProps}
                    simulated
                    progress={getAdventDecorationProgress(receipts)}
                />
            ) : (
                <LiveAdventGiftCollection
                    {...collectionProps}
                    onClose={onClose}
                />
            );
            break;
        }
        case 'reminders':
            detail = (
                <div className="mx-auto flex w-full max-w-lg flex-col gap-4 p-5 sm:p-8">
                    {reminderSettings}
                    <GameCandyButton
                        tone="grass"
                        size="md"
                        onClick={() => {
                            restoreReminderFocus.current = true;
                            returnToCalendar();
                        }}
                    >
                        Natrag na kalendar
                    </GameCandyButton>
                </div>
            );
            break;
    }

    // VoiceOver reads the focused region before the newly mounted status.
    const reward =
        screen.kind === 'award' ? screen.receipt.rewards[screen.index] : null;
    return (
        <section
            ref={detailRef}
            tabIndex={-1}
            aria-label={
                reward
                    ? getAdventRewardSummary(reward)
                    : 'Detalji adventskog kalendara'
            }
            className={cx(
                'outline-none',
                screen.kind === 'award' && gameSwapFrameClassName,
            )}
        >
            {detail}
        </section>
    );
}
