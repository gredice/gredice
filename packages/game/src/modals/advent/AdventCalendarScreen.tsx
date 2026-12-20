'use client';

import { Button } from '@gredice/ui/Button';
import { GameSantaHatIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { useGameFlags } from '../../GameFlagsContext';
import type {
    AdventCalendar,
    AdventCalendarDay,
} from '../../hooks/adventCampaignRequests';
import { AdventDayCell, getDayVariant } from './AdventDayCell';
import { AdventLegalLinks } from './AdventLegalLinks';
import { formatAdventOpening } from './adventOpeningTime';
import { adventTitleFont } from './fonts';
import { WinterAdventCalendar } from './WinterAdventCalendar';

export type AdventCalendarScreenProps = {
    actions?: ReactNode;
    focusDay?: number | null;
    retryDay?: number | null;
    calendar: AdventCalendar;
    onDayClick: (day: AdventCalendarDay) => void;
    isOpening: boolean;
    simulated?: boolean;
    futureDay: number | null;
    openError: string | null;
    retryOpen?: () => void;
    refresh?: () => void;
    /** The door that was pressed and is opening now. */
    openingDay?: number | null;
    /**
     * The calendar was already shown in this dialog: its doors do not pop
     * in again, and the progress fills on from `previousOpenedCount`.
     */
    boardSettled?: boolean;
    previousOpenedCount?: number | null;
};

// Calendar grid layout - shuffled positions for visual interest
// Day 24 spans 2 columns, so we have 23 entries + day 24 taking 2 spaces = 25 grid cells (5x5)
const calendarLayout = [
    15, 21, 3, 18, 5, 6, 22, 16, 12, 1, 9, 2, 23, 10, 14, 19, 8, 7, 17, 4, 11,
    13, 20, 24,
];

const finalRewardMessages = {
    eligible: 'Za fizički poklon iznenađenja otvori svih 24 polja.',
    earned: 'Ostvario si pravo na fizički poklon. Poslat ćemo ti anketu za dostavu ili preuzimanje.',
    not_eligible:
        'Za fizički poklon potrebno je otvoriti svih 24 polja. Propuštena polja više se ne mogu otvoriti.',
};

const simulatedFinalRewardMessages = {
    eligible: 'Za ogledni završni poklon otvori sva 24 polja.',
    earned: 'Ostvario si ogledni završni poklon.',
    not_eligible: 'Ogledni završni poklon zahtijeva sva 24 otvorena polja.',
};

export function AdventCalendarScreen({
    calendar,
    simulated = false,
    onDayClick,
    isOpening,
    futureDay,
    openError,
    retryOpen,
    refresh,
    actions,
    focusDay,
    retryDay,
    openingDay,
    boardSettled,
    previousOpenedCount,
}: AdventCalendarScreenProps) {
    const { enableAdventCalendarRedesignFlag } = useGameFlags();
    const focusRef = useRef<HTMLButtonElement>(null);
    const recoveryId = useId();
    const focusRequest = useRef<{
        day: number;
        fallback: HTMLButtonElement | null;
    } | null>(null);
    const { campaign, days, finalReward } = calendar;
    const targetStatus = days.find((day) => day.day === focusDay)?.status;
    const recoveryControl = retryOpen
        ? enableAdventCalendarRedesignFlag
            ? retryDay
            : 'retry'
        : refresh
          ? 'refresh'
          : null;
    const targetReady =
        targetStatus !== undefined &&
        (!refresh ||
            targetStatus !== 'available' ||
            (enableAdventCalendarRedesignFlag && recoveryControl === focusDay));

    useLayoutEffect(() => {
        if (focusRequest.current?.day !== focusDay) focusRequest.current = null;
        if (!focusDay || isOpening) return;

        const request = focusRequest.current;
        if (request && !request.fallback) return;

        const fallback = request?.fallback;
        const activeElement = document.activeElement;
        // Move focus before the dialog's focus trap reacts to a removed refresh button.
        if (
            fallback &&
            activeElement !== fallback &&
            (fallback.isConnected || activeElement !== document.body)
        ) {
            focusRequest.current = { day: focusDay, fallback: null };
            return;
        }

        const target = focusRef.current;
        if (targetReady && target && !target.disabled) {
            target.focus();
            focusRequest.current = { day: focusDay, fallback: null };
        } else if (recoveryControl && !fallback?.isConnected) {
            const recovery = document.getElementById(recoveryId);
            if (recovery instanceof HTMLButtonElement && !recovery.disabled) {
                recovery.focus();
                focusRequest.current = { day: focusDay, fallback: recovery };
            }
        }
    }, [focusDay, isOpening, recoveryControl, recoveryId, targetReady]);

    useLayoutEffect(() => {
        if (!retryDay || isOpening) return;
        // Disabling a door can leave focus on the body or behind the modal.
        // Keep any control the player moved to while waiting.
        const active = document.activeElement;
        if (
            active === document.body ||
            active?.closest('[inert], [aria-hidden="true"]')
        ) {
            document.getElementById(recoveryId)?.focus();
        }
    }, [isOpening, recoveryId, retryDay]);

    const rewardStatusMessage = (
        simulated ? simulatedFinalRewardMessages : finalRewardMessages
    )[finalReward.status];
    const graceDay = days.find(
        (day) => day.status === 'available' && day.day !== campaign.today,
    );
    const graceMessage = graceDay
        ? `Još danas možeš otvoriti ${graceDay.day}. polje.`
        : null;

    if (enableAdventCalendarRedesignFlag) {
        return (
            <WinterAdventCalendar
                actions={actions}
                boardSettled={boardSettled}
                calendar={calendar}
                focusDay={focusDay}
                focusRef={focusRef}
                futureDay={futureDay}
                graceMessage={graceMessage}
                isOpening={isOpening}
                onDayClick={onDayClick}
                openError={openError}
                openingDay={openingDay}
                previousOpenedCount={previousOpenedCount}
                recoveryId={recoveryId}
                refresh={refresh}
                retryDay={retryDay}
                retryOpen={retryOpen}
                rewardStatusMessage={rewardStatusMessage}
                simulated={simulated}
            />
        );
    }

    const dayMap = new Map(days.map((d) => [d.day, d]));
    const future = futureDay === null ? undefined : dayMap.get(futureDay);
    const today =
        campaign.today === null ? undefined : dayMap.get(campaign.today);
    const nextOpening = campaign.nextOpensAt
        ? formatAdventOpening(campaign.nextOpensAt, campaign.timeZone)
        : null;

    return (
        <Stack spacing={4} className="p-4 px-8">
            {/* Header */}
            <div className="flex items-center gap-2 pr-8 md:pr-12">
                <Stack spacing={0}>
                    <Typography
                        level="h4"
                        className={`font-extrabold ${adventTitleFont.className}`}
                    >
                        Adventski kalendar
                    </Typography>
                    {campaign.status === 'upcoming' && (
                        <Typography level="body2">
                            Kalendar se otvara{' '}
                            {formatAdventOpening(
                                campaign.startsAt,
                                campaign.timeZone,
                            )}
                            .
                        </Typography>
                    )}
                    {campaign.status === 'closed' && (
                        <Typography level="body2">
                            Darivanje je završilo. Svoje poklone možeš vidjeti u
                            otvorenim poljima.
                        </Typography>
                    )}
                    {today && (
                        <Typography level="body2" className="text-balance">
                            Danas je {today.day}. prosinca.{' '}
                            {today.status === 'available' &&
                                'Otvori današnje polje.'}
                            {today.status === 'opened' &&
                                (simulated
                                    ? 'Današnja ogledna nagrada je otvorena.'
                                    : 'Današnja nagrada je spremljena.')}
                        </Typography>
                    )}
                    {graceMessage && (
                        <Typography level="body2">{graceMessage}</Typography>
                    )}
                    {!graceMessage &&
                        today?.status === 'opened' &&
                        nextOpening && (
                            <Typography level="body2">
                                Sljedeće otvaranje: {nextOpening}.
                            </Typography>
                        )}
                </Stack>
            </div>

            <AdventLegalLinks
                rulesUrl={campaign.rulesUrl}
                privacyUrl={campaign.privacyUrl}
            />
            <Typography level="body3">{rewardStatusMessage}</Typography>

            {/* Calendar grid */}
            <div className="relative rounded-[1.125rem] border-4 border-b-8 border-[#E6CAB5] bg-[#C1977C] p-3 shadow-[0_6px_14px_rgb(42_27_15_/_0.16)]">
                <div className="grid grid-cols-5 gap-0 grid-rows-[repeat(5,1fr)] h-full aspect-[0.625] w-full">
                    {calendarLayout.map((dayNum) => {
                        const dayData = dayMap.get(dayNum);
                        if (!dayData) return null;

                        return (
                            <AdventDayCell
                                key={dayNum}
                                day={dayNum}
                                buttonRef={
                                    focusDay === dayNum ? focusRef : undefined
                                }
                                variant={getDayVariant(dayNum)}
                                status={dayData.status}
                                isToday={today?.day === dayNum}
                                disabled={
                                    isOpening ||
                                    Boolean(
                                        refresh &&
                                            dayData.status === 'available',
                                    )
                                }
                                onClick={() => onDayClick(dayData)}
                                colSpan={dayNum === 24 ? 2 : 1}
                            />
                        );
                    })}
                </div>
                <GameSantaHatIcon
                    aria-hidden
                    className="pointer-events-none size-24 md:size-36 absolute right-[-40px] top-[-80px] md:right-[-54px] md:top-[-120px]"
                />
            </div>
            <div className="text-sm" role="status">
                {isOpening && 'Provjeravam nagradu…'}
                {future?.status === 'future' && (
                    <>
                        Dan {future.day} otvara se{' '}
                        {formatAdventOpening(future.opensAt, campaign.timeZone)}
                        .
                    </>
                )}
            </div>
            {openError && (
                <p role="alert" className="text-sm">
                    {openError}
                </p>
            )}
            {retryOpen && (
                <Button
                    variant="outlined"
                    onClick={retryOpen}
                    disabled={isOpening}
                    id={recoveryId}
                >
                    Provjeri ponovno
                </Button>
            )}
            {actions}
            {refresh && !retryOpen && (
                <Stack spacing={2}>
                    <p role="alert" className="text-sm">
                        Dostupnost nije moguće osvježiti.
                    </p>
                    <Button
                        id={recoveryId}
                        variant="outlined"
                        onClick={refresh}
                    >
                        Osvježi kalendar
                    </Button>
                </Stack>
            )}
        </Stack>
    );
}
