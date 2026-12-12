'use client';

import { Calendar, Left, Navigate } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { Stack } from '@gredice/ui/Stack';
import { cx } from '@gredice/ui/utils';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { createContext, useEffect, useState, useTransition } from 'react';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { FarmViewPicker } from '../../components/FarmViewPicker';
import { FarmScheduleSectionSkeleton } from './FarmScheduleSectionSkeleton';
import { ScheduleTaskReturnFocus } from './ScheduleTaskReturnFocus';
import { getFarmScheduleDateKey } from './scheduleShared';
import {
    type ScheduleGrouping,
    scheduleGroupingOptions,
    useScheduleGrouping,
} from './useScheduleGrouping';

export const ScheduleGroupingContext = createContext<ScheduleGrouping>('bed');

interface FarmScheduleNavigationFrameProps {
    userId?: string;
    children: ReactNode;
    labelPrintSlot: ReactNode;
    selectedDateKey: string;
}

function formatDateParam(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey: string) {
    const [year, month, day] = dateKey.split('-').map(Number);
    const date = new Date();
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
}

function getOffsetDate(date: Date, offset: number) {
    const newDate = new Date(date);
    newDate.setDate(newDate.getDate() + offset);
    return newDate;
}

function buildScheduleHref(dateKey: string) {
    return `/schedule?date=${dateKey}` as Route;
}

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>) {
    return (
        event.button !== 0 ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.shiftKey
    );
}

function FarmSchedulePendingSections() {
    return (
        <Stack spacing={8} aria-hidden="true">
            <FarmScheduleSectionSkeleton />
            <FarmScheduleSectionSkeleton />
            <FarmScheduleSectionSkeleton />
        </Stack>
    );
}

export function FarmScheduleNavigationFrame({
    userId,
    children,
    labelPrintSlot,
    selectedDateKey,
}: FarmScheduleNavigationFrameProps) {
    const router = useRouter();
    const [isRoutePending, startTransition] = useTransition();
    const [optimisticDateKey, setOptimisticDateKey] = useState(selectedDateKey);

    useEffect(() => {
        if (!isRoutePending) setOptimisticDateKey(selectedDateKey);
    }, [selectedDateKey, isRoutePending]);

    const date = parseDateKey(optimisticDateKey);
    const { grouping, saveGrouping, saveError } = useScheduleGrouping(userId);
    const week = Array.from({ length: 7 }, (_, i) =>
        getOffsetDate(date, i - ((date.getDay() + 6) % 7)),
    );
    const dateFormatted = new Intl.DateTimeFormat('hr-HR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(date);
    const today = getFarmScheduleDateKey(new Date());

    const prevDateKey = formatDateParam(getOffsetDate(date, -7));
    const nextDateKey = formatDateParam(getOffsetDate(date, 7));
    const prevHref = buildScheduleHref(prevDateKey);
    const nextHref = buildScheduleHref(nextDateKey);
    const showPendingContent = isRoutePending;

    useEffect(() => {
        router.prefetch(prevHref);
        router.prefetch(nextHref);
    }, [nextHref, prevHref, router]);

    function navigateToDate(
        event: MouseEvent<HTMLAnchorElement>,
        dateKey: string,
        href: Route,
    ) {
        if (event.defaultPrevented || isModifiedClick(event)) {
            return;
        }

        event.preventDefault();
        selectDate(dateKey, href);
    }

    function selectDate(dateKey: string, href: Route) {
        if (dateKey === optimisticDateKey) return;
        setOptimisticDateKey(dateKey);

        startTransition(() => {
            router.push(href);
        });
    }

    return (
        <FarmPage aria-busy={showPendingContent}>
            <ScheduleTaskReturnFocus />
            <FarmPageHeader
                title="Raspored"
                titleClassName="max-[360px]:text-[1.35rem]"
                actions={
                    <>
                        {showPendingContent ? null : labelPrintSlot}
                        <FarmViewPicker<ScheduleGrouping>
                            className="max-[359px]:px-2 max-[359px]:text-xs"
                            value={grouping}
                            label="Grupiranje zadataka"
                            onValueChange={saveGrouping}
                            options={scheduleGroupingOptions}
                        />
                    </>
                }
            />
            {saveError && (
                <p
                    role="alert"
                    className="text-sm text-red-700 dark:text-red-300"
                >
                    Prikaz nije spremljen na ovom uređaju.
                </p>
            )}
            <nav
                aria-label="Odabir dana"
                className="farm-panel py-2 max-[359px]:-mx-2 min-[376px]:px-2"
            >
                <div className="flex items-center max-[375px]:px-2">
                    <Link
                        href={prevHref}
                        aria-label="Prethodni tjedan"
                        className="farm-icon-action"
                        onClick={(event) =>
                            navigateToDate(event, prevDateKey, prevHref)
                        }
                    >
                        <Left aria-hidden className="size-5" />
                    </Link>
                    <label
                        className={cx(
                            'relative flex min-h-11 grow items-center gap-1 rounded-xl focus-within:ring-2 focus-within:ring-primary text-sm font-semibold max-[360px]:text-xs',
                            showPendingContent && 'animate-pulse',
                        )}
                    >
                        <Calendar
                            className="size-4 max-[360px]:hidden"
                            aria-hidden
                        />
                        {dateFormatted}
                        <input
                            type="date"
                            aria-label="Odaberi datum"
                            className="absolute inset-0 w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full"
                            value={optimisticDateKey}
                            onChange={(event) => {
                                const key = event.currentTarget.value;
                                if (/^\d{4}-\d{2}-\d{2}$/.test(key))
                                    selectDate(key, buildScheduleHref(key));
                            }}
                        />
                    </label>
                    <Link
                        href={buildScheduleHref(today)}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-sm font-semibold text-primary hover:bg-muted"
                        onClick={(event) =>
                            navigateToDate(
                                event,
                                today,
                                buildScheduleHref(today),
                            )
                        }
                    >
                        Danas
                    </Link>
                    <Link
                        href={nextHref}
                        aria-label="Sljedeći tjedan"
                        className="farm-icon-action"
                        onClick={(event) =>
                            navigateToDate(event, nextDateKey, nextHref)
                        }
                    >
                        <Navigate aria-hidden className="size-5" />
                    </Link>
                </div>
                <div className="grid grid-cols-7 min-[376px]:gap-0.5">
                    {week.map((day, index) => {
                        const key = formatDateParam(day);
                        const href = buildScheduleHref(key);
                        const selected = key === optimisticDateKey;
                        return (
                            <Link
                                key={key}
                                href={href}
                                prefetch={false}
                                onClick={(event) =>
                                    navigateToDate(event, key, href)
                                }
                                aria-current={selected ? 'date' : undefined}
                                aria-label={day.toLocaleDateString('hr-HR', {
                                    dateStyle: 'full',
                                })}
                                className={cx(
                                    'flex min-h-14 flex-col items-center justify-center rounded-xl py-1.5',
                                    selected
                                        ? 'bg-primary text-primary-foreground'
                                        : 'hover:bg-muted',
                                    !selected &&
                                        key === today &&
                                        'ring-1 ring-inset ring-primary',
                                )}
                            >
                                <span
                                    className={cx(
                                        'text-xs',
                                        !selected && 'text-muted-foreground',
                                    )}
                                >
                                    {
                                        [
                                            'Pon',
                                            'Uto',
                                            'Sri',
                                            'Čet',
                                            'Pet',
                                            'Sub',
                                            'Ned',
                                        ][index]
                                    }
                                </span>
                                <span className="font-bold tabular-nums">
                                    {day.getDate()}
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
            <ScheduleGroupingContext value={grouping}>
                {showPendingContent ? (
                    <FarmSchedulePendingSections />
                ) : (
                    children
                )}
            </ScheduleGroupingContext>
        </FarmPage>
    );
}
