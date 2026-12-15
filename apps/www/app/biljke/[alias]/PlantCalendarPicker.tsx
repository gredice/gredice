'use client';

import type { PlantData } from '@gredice/client';
import { GameCalendarIcon, GameSeedlingIcon } from '@gredice/ui/GameIcons';
import { NoDataPlaceholder } from '@gredice/ui/NoDataPlaceholder';
import { Stack } from '@gredice/ui/Stack';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import { useEffect, useState } from 'react';
import { FeedbackModal } from '../../../components/shared/feedback/FeedbackModal';
import { CalendarInfoChip } from '../CalendarInfoChip';
import {
    PlantGrowthCalendar,
    type PlantGrowthCalendarWindows,
} from './PlantGrowthCalendar';
import { PlantYearCalendar } from './PlantYearCalendar';

export function PlantCalendarPicker({
    calendar,
    windows,
    initialDay,
    feedbackData,
}: {
    calendar: PlantData['calendar'];
    windows: PlantGrowthCalendarWindows;
    initialDay: string;
    feedbackData: {
        plantId: number;
        plantAlias: string;
        sortId?: number;
        sortAlias?: string;
    };
}) {
    // Match the static markup first, then move both calendars to today's date.
    const [now, setNow] = useState(() => new Date(`${initialDay}T12:00:00`));
    useEffect(() => {
        setNow(new Date());
    }, []);
    const hasCalendarData =
        Boolean(calendar) && Object.keys(calendar).length > 0;

    return (
        <Stack spacing={2} className="group">
            <Stack
                spacing={0}
                className="bg-muted p-2 rounded-lg border shadow-xs"
            >
                {hasCalendarData ? (
                    <Tabs defaultValue="year">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                            <TabsList className="grid w-fit min-w-0 max-w-full grid-cols-2 overflow-hidden">
                                <TabsTrigger
                                    value="year"
                                    className="flex min-w-0 gap-1 overflow-hidden px-2"
                                >
                                    <GameCalendarIcon
                                        aria-hidden
                                        className="size-5 shrink-0"
                                    />
                                    <span className="truncate">
                                        Kalendar sijanja
                                    </span>
                                </TabsTrigger>
                                <TabsTrigger
                                    value="growth"
                                    className="flex min-w-0 gap-1 overflow-hidden px-2"
                                >
                                    <GameSeedlingIcon
                                        aria-hidden
                                        className="size-5 shrink-0"
                                    />
                                    <span className="truncate">
                                        Kalendar rasta
                                    </span>
                                </TabsTrigger>
                            </TabsList>
                            <CalendarInfoChip className="self-center" />
                        </div>
                        <TabsContent value="year">
                            <div className="overflow-hidden rounded-md">
                                <PlantYearCalendar
                                    activities={calendar}
                                    now={now}
                                />
                            </div>
                            <Typography
                                level="body3"
                                className="italic text-right text-balance mt-1"
                            >
                                Kalendar sijanja prikazuje smjernice za sjetvu i
                                razvoj biljke kroz godinu.
                            </Typography>
                        </TabsContent>
                        <TabsContent value="growth">
                            <div className="overflow-hidden rounded-md">
                                <PlantGrowthCalendar
                                    windows={windows}
                                    now={now}
                                />
                            </div>
                            <Typography
                                level="body2"
                                className="italic text-right text-balance"
                            >
                                Kalendar rasta prikazuje faze biljke ako se
                                biljka sije danas.
                            </Typography>
                        </TabsContent>
                    </Tabs>
                ) : (
                    <NoDataPlaceholder>
                        Nema podataka o kalendaru
                    </NoDataPlaceholder>
                )}
            </Stack>
            <FeedbackModal
                topic={
                    feedbackData.sortId
                        ? 'www/plants/sorts/calendar'
                        : 'www/plants/calendar'
                }
                data={feedbackData}
                className="self-end group-hover:opacity-100 opacity-0 transition-opacity"
            />
        </Stack>
    );
}
