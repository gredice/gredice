'use client';

import { useRef, useState } from 'react';
import {
    type AdventCalendar,
    type AdventCalendarDay,
    type AdventReceipt,
    AdventRequestError,
    isAdventOpenUncertain,
} from '../../hooks/adventCampaignRequests';
import { AdventAlreadyOpenedScreen } from './AdventAlreadyOpenedScreen';
import { AdventAwardScreen } from './AdventAwardScreen';
import { AdventCalendarScreen } from './AdventCalendarScreen';
import { AdventMissedDayScreen } from './AdventMissedDayScreen';
import { AdventWelcomeScreen } from './AdventWelcomeScreen';

type AdventScreen =
    | { kind: 'welcome' | 'calendar' }
    | { kind: 'award'; receipt: AdventReceipt; index: number }
    | { kind: 'missed'; day: number }
    | { kind: 'opened'; receipt: AdventReceipt };

type AdventCalendarFlowProps = {
    calendar: AdventCalendar;
    openDay: (input: {
        day: number;
        verifyFirst?: boolean;
    }) => Promise<{ receipt: AdventReceipt }>;
    isOpening?: boolean;
    refreshFailed?: boolean;
    refresh?: () => void;
    simulated?: boolean;
};

export function AdventCalendarFlow({
    calendar,
    openDay,
    isOpening = false,
    refreshFailed = false,
    refresh,
    simulated = false,
}: AdventCalendarFlowProps) {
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
    const opening = useRef(false);
    const returnToCalendar = () => setScreen({ kind: 'calendar' });

    async function openReward(day: number, verifyFirst = false) {
        if (opening.current) return;
        opening.current = true;
        setFutureDay(null);
        setFailedDay(null);
        setOpenError(null);

        try {
            const { receipt } = await openDay({ day, verifyFirst });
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

    if (
        screen.kind === 'welcome' &&
        calendar.campaign.status === 'active' &&
        calendar.finalReward.status === 'eligible'
    ) {
        return (
            <AdventWelcomeScreen
                rulesUrl={calendar.campaign.rulesUrl}
                privacyUrl={calendar.campaign.privacyUrl}
                simulated={simulated}
                onContinue={returnToCalendar}
            />
        );
    }

    switch (screen.kind) {
        case 'award':
            return (
                <AdventAwardScreen
                    receipt={screen.receipt}
                    index={screen.index}
                    timeZone={calendar.campaign.timeZone}
                    nextOpensAt={calendar.campaign.nextOpensAt}
                    simulated={simulated}
                    finalRewardEarned={
                        screen.receipt.day === 24 &&
                        calendar.finalReward.status === 'earned'
                    }
                    onContinue={() => {
                        if (screen.index + 1 < screen.receipt.rewards.length) {
                            setScreen({ ...screen, index: screen.index + 1 });
                        } else {
                            returnToCalendar();
                        }
                    }}
                />
            );
        case 'opened':
            return (
                <AdventAlreadyOpenedScreen
                    receipt={screen.receipt}
                    timeZone={calendar.campaign.timeZone}
                    simulated={simulated}
                    onClose={returnToCalendar}
                />
            );
        case 'missed':
            return (
                <AdventMissedDayScreen
                    day={screen.day}
                    onClose={returnToCalendar}
                />
            );
        case 'welcome':
        case 'calendar':
            return (
                <AdventCalendarScreen
                    calendar={calendar}
                    simulated={simulated}
                    onDayClick={handleDayClick}
                    isOpening={isOpening}
                    futureDay={futureDay}
                    openError={openError}
                    retryOpen={
                        failedDay === null
                            ? undefined
                            : () => void openReward(failedDay, true)
                    }
                    refresh={refreshFailed ? refresh : undefined}
                />
            );
    }
}
