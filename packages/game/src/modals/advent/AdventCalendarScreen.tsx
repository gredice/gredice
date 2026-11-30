'use client';

import { Button } from '@gredice/ui/Button';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type {
    AdventCalendar,
    AdventCalendarDay,
} from '../../hooks/adventCampaignRequests';
import { SantaCapIcon } from '../../icons/SantaCap';
import { AdventDayCell, getDayVariant } from './AdventDayCell';
import { formatAdventOpening } from './adventOpeningTime';
import { adventTitleFont } from './fonts';

type AdventCalendarScreenProps = {
    calendar: AdventCalendar;
    onDayClick: (day: AdventCalendarDay) => void;
    isOpening: boolean;
    futureDay: number | null;
    openError: string | null;
    retryOpen?: () => void;
    refresh?: () => void;
};

// Calendar grid layout - shuffled positions for visual interest
// Day 24 spans 2 columns, so we have 23 entries + day 24 taking 2 spaces = 25 grid cells (5x5)
const calendarLayout = [
    15, 21, 3, 18, 5, 6, 22, 16, 12, 1, 9, 2, 23, 10, 14, 19, 8, 7, 17, 4, 11,
    13, 20, 24,
];

export function AdventCalendarScreen({
    calendar,
    onDayClick,
    isOpening,
    futureDay,
    openError,
    retryOpen,
    refresh,
}: AdventCalendarScreenProps) {
    const { campaign, days } = calendar;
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
                        className={`font-bold ${adventTitleFont.className}`}
                    >
                        Adventski kalendar
                    </Typography>
                    {today && (
                        <Typography level="body2" className="text-balance">
                            Danas je {today.day}. prosinca.{' '}
                            {today.status === 'available' &&
                                'Otvori današnje polje.'}
                            {today.status === 'opened' &&
                                'Današnja nagrada je spremljena.'}
                        </Typography>
                    )}
                    {today?.status === 'opened' && nextOpening && (
                        <Typography level="body2">
                            Sljedeće otvaranje: {nextOpening}.
                        </Typography>
                    )}
                </Stack>
            </div>

            {/* Calendar grid */}
            <div className="bg-[#C1977C] p-3 border-4 border-[#E6CAB5] relative">
                <div className="grid grid-cols-5 gap-0 grid-rows-[repeat(5,1fr)] h-full aspect-[0.625] w-full">
                    {calendarLayout.map((dayNum) => {
                        const dayData = dayMap.get(dayNum);
                        if (!dayData) return null;

                        return (
                            <AdventDayCell
                                key={dayNum}
                                day={dayNum}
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
                <SantaCapIcon
                    className="size-24 md:size-36 absolute right-[-40px] top-[-80px] md:right-[-54px] md:top-[-120px]"
                    width={512}
                    height={512}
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
                >
                    Provjeri ponovno
                </Button>
            )}
            {refresh && !retryOpen && (
                <Stack spacing={2}>
                    <p role="alert" className="text-sm">
                        Dostupnost nije moguće osvježiti.
                    </p>
                    <Button variant="outlined" onClick={refresh}>
                        Osvježi kalendar
                    </Button>
                </Stack>
            )}
            <a
                className="text-sm underline"
                href={campaign.rulesUrl}
                target="_blank"
                rel="noreferrer"
            >
                Pravila Adventa
            </a>
        </Stack>
    );
}
