import { Row } from '@gredice/ui/Row';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { Fragment, type ReactNode } from 'react';
import {
    type CalendarRangeInput,
    getCalendarRangeSegments,
} from './calendarRangePosition';

const plantCalendarMonths = [
    'I',
    'II',
    'III',
    'IV',
    'V',
    'VI',
    'VII',
    'VIII',
    'IX',
    'X',
    'XI',
    'XII',
];

export type PlantMonthCalendarRow = {
    color: string;
    key: string;
    label: string;
    leading?: ReactNode;
    ranges?: readonly CalendarRangeInput[];
    title?: string;
    trailing?: ReactNode;
};

export type PlantMonthCalendarProps = {
    gridClassName?: string;
    labelCellClassName?: string;
    monthCellClassName?: string;
    monthHeaderClassName?: string;
    now?: Date;
    rows: readonly PlantMonthCalendarRow[];
    showToday?: boolean;
};

export function PlantMonthCalendar({
    gridClassName = 'grid min-w-[34rem] grid-cols-[clamp(148px,32%,166px)_repeat(12,minmax(0,1fr))] rounded-lg text-sm relative',
    labelCellClassName = 'mx-2 min-w-0 overflow-hidden',
    monthCellClassName = 'relative border-l',
    monthHeaderClassName = 'min-w-0 overflow-hidden border-l py-2 text-center',
    now,
    rows,
    showToday = true,
}: PlantMonthCalendarProps) {
    if (rows.length === 0) {
        return null;
    }

    const currentDate = now ?? new Date();
    const currentMonth = currentDate.getMonth();
    const daysInCurrentMonth = new Date(
        currentDate.getFullYear(),
        currentMonth + 1,
        0,
    ).getDate();
    const currentMonthProgress = currentDate.getDate() / daysInCurrentMonth;

    return (
        <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Allow keyboard scrolling on narrow screens.
            tabIndex={0}
            aria-label="Kalendar po mjesecima"
            className="w-full overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
            <div className={gridClassName}>
                <div></div>
                {plantCalendarMonths.map((month) => (
                    <Typography
                        key={month}
                        aria-hidden
                        level="body2"
                        center
                        className={monthHeaderClassName}
                    >
                        {month}
                    </Typography>
                ))}
                {rows.map((row) => (
                    <Fragment key={row.key}>
                        <Row
                            justifyContent="space-between"
                            spacing={2}
                            className={labelCellClassName}
                        >
                            <Row spacing={2} className="min-w-0">
                                {row.leading}
                                <Typography
                                    level="body2"
                                    title={row.title ?? row.label}
                                    className="min-w-0 truncate whitespace-nowrap"
                                >
                                    <span aria-hidden>{row.label}</span>
                                    <span className="sr-only">
                                        {row.title ?? row.label}
                                    </span>
                                </Typography>
                            </Row>
                            {row.trailing ?? (
                                <div
                                    className={cx(
                                        'ml-2 inline-block size-4 shrink-0 rounded-full',
                                        row.color,
                                    )}
                                />
                            )}
                        </Row>
                        <div
                            aria-hidden
                            className="relative col-span-12 grid grid-cols-12"
                        >
                            {plantCalendarMonths.map((month) => (
                                <div
                                    key={month}
                                    className={monthCellClassName}
                                />
                            ))}
                            {getCalendarRangeSegments(row.ranges).map(
                                (segment) => (
                                    <div
                                        key={`${segment.start}-${segment.width}`}
                                        title={row.title ?? row.label}
                                        className={cx(
                                            'absolute inset-y-1 rounded-full',
                                            row.color,
                                        )}
                                        style={{
                                            left: `${segment.start * 100}%`,
                                            width: `${segment.width * 100}%`,
                                        }}
                                    />
                                ),
                            )}
                        </div>
                    </Fragment>
                ))}
                {showToday ? (
                    <div className="relative grid grid-cols-subgrid [grid-column:2/-1]">
                        <div
                            className="absolute bottom-0 w-0.5 bg-red-600"
                            style={{
                                top: `${-(rows.length + 1) * 20}px`,
                                left: `${((currentMonth + currentMonthProgress) / 12) * 100}%`,
                            }}
                        />
                    </div>
                ) : null}
            </div>
        </section>
    );
}
