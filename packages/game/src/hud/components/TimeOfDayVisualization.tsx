'use client';

import { cx } from '@gredice/ui/utils';
import {
    type HTMLAttributes,
    type KeyboardEvent,
    type PointerEvent as ReactPointerEvent,
    useCallback,
    useId,
} from 'react';
import { clampTimeOfDay } from '../../utils/timeOfDay';

/*
 * The day is drawn on a 100 x 32 grid that stretches to the band's full
 * width (the arcs reach both edges); the sun or moon and the hour labels
 * are HTML on top, so they keep their shape at any width. The compact band
 * keeps a little room at the ends so the marker never leaves it.
 */
const VIEWBOX_HEIGHT = 32;
const COMPACT_X_INSET = 6;

function viewBoxFor(compact: boolean) {
    const inset = compact ? COMPACT_X_INSET : 0;
    return { inset, width: 100 + inset * 2 };
}

/** Where a point of the 100 x 32 grid lands in the band, in percent. */
function toBandPercent(x: number, y: number, compact: boolean) {
    const { inset, width } = viewBoxFor(compact);
    return {
        left: ((x + inset) / width) * 100,
        top: (y / VIEWBOX_HEIGHT) * 100,
    };
}

function formatTimeOfDayLabel(timeOfDay: number) {
    const totalMinutes = Math.round(clampTimeOfDay(timeOfDay) * 24 * 60);
    if (totalMinutes >= 24 * 60) {
        return '24:00';
    }

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes
        .toString()
        .padStart(2, '0')}`;
}

/** The first and last hour labels sit inside the band, not centred on its edge. */
function tickLabelTranslate(tick: number, compact: boolean) {
    if (compact) {
        return '-50%';
    }
    if (tick <= 0) {
        return '0%';
    }
    if (tick >= 1) {
        return '-100%';
    }
    return '-50%';
}

const timeTicks = [0, 0.25, 0.5, 0.75, 1];

function getDayPoint(timeOfDay: number) {
    const clamped = clampTimeOfDay(timeOfDay);
    const x = clamped * 100;

    if (clamped >= 0.2 && clamped <= 0.8) {
        const t = (clamped - 0.2) / 0.6;
        const y = (1 - t) * (1 - t) * 24 + 2 * (1 - t) * t * 5 + t * t * 24;
        return { x, y };
    }

    if (clamped > 0.8) {
        const t = (clamped - 0.8) / 0.2;
        return { x, y: 24 - Math.sin(t * Math.PI * 0.5) * 8 };
    }

    const t = clamped / 0.2;
    return { x, y: 16 + Math.sin(t * Math.PI * 0.5) * 8 };
}

export type TimeOfDayVisualizationProps = Omit<
    HTMLAttributes<HTMLDivElement>,
    'onChange'
> & {
    compact?: boolean;
    interactive?: boolean;
    onChange?: (timeOfDay: number) => void;
    timeOfDay: number;
};

export function TimeOfDayVisualization({
    className,
    compact = false,
    interactive = false,
    onChange,
    timeOfDay,
    ...props
}: TimeOfDayVisualizationProps) {
    const clampedTimeOfDay = clampTimeOfDay(timeOfDay);
    const point = getDayPoint(clampedTimeOfDay);
    const isDaytime = clampedTimeOfDay >= 0.2 && clampedTimeOfDay <= 0.8;
    const generatedId = useId().replaceAll(':', '');
    const dayArcId = `${generatedId}-dayArc`;
    const nightArcId = `${generatedId}-nightArc`;
    const { inset, width: viewBoxWidth } = viewBoxFor(compact);
    const viewBox = `${-inset} 0 ${viewBoxWidth} ${VIEWBOX_HEIGHT}`;
    const marker = toBandPercent(point.x, point.y, compact);

    const updateFromPointer = useCallback(
        (event: ReactPointerEvent<HTMLDivElement>) => {
            if (!interactive || !onChange) {
                return;
            }

            const rect = event.currentTarget.getBoundingClientRect();
            if (rect.width <= 0) {
                return;
            }

            // Back from the band's width to the 0-100 day grid.
            const gridX =
                ((event.clientX - rect.left) / rect.width) * viewBoxWidth -
                inset;
            onChange(clampTimeOfDay(gridX / 100));
        },
        [inset, interactive, onChange, viewBoxWidth],
    );

    const handlePointerDown = useCallback(
        (event: ReactPointerEvent<HTMLDivElement>) => {
            if (!interactive || !onChange) {
                return;
            }

            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            updateFromPointer(event);
        },
        [interactive, onChange, updateFromPointer],
    );

    const handlePointerMove = useCallback(
        (event: ReactPointerEvent<HTMLDivElement>) => {
            if (!interactive || !onChange || event.buttons !== 1) {
                return;
            }

            updateFromPointer(event);
        },
        [interactive, onChange, updateFromPointer],
    );

    const handleKeyDown = useCallback(
        (event: KeyboardEvent<HTMLDivElement>) => {
            if (!interactive || !onChange) {
                return;
            }

            const step = event.shiftKey ? 1 / 24 : 1 / 96;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                event.preventDefault();
                onChange(clampTimeOfDay(clampedTimeOfDay - step));
            } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                event.preventDefault();
                onChange(clampTimeOfDay(clampedTimeOfDay + step));
            } else if (event.key === 'Home') {
                event.preventDefault();
                onChange(0);
            } else if (event.key === 'End') {
                event.preventDefault();
                onChange(1);
            }
        },
        [clampedTimeOfDay, interactive, onChange],
    );

    const isInteractive = interactive && typeof onChange === 'function';
    const containerClassName = cx(
        compact ? 'h-20' : 'h-28',
        // A little sky band, like the backdrop of the garden.
        'relative w-full select-none overflow-visible rounded-2xl bg-gradient-to-b from-[#bfe6ff] via-[#e6f5ff] to-[#fbf1e4] shadow-[inset_0_-3px_0_rgb(42_27_15/0.07)] outline-hidden ring-offset-background dark:from-slate-800 dark:via-slate-900 dark:to-slate-950',
        isInteractive &&
            'touch-none cursor-ew-resize focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
    );
    const visualization = (
        <>
            <svg
                aria-hidden="true"
                className="absolute inset-0 h-full w-full overflow-visible"
                preserveAspectRatio="none"
                viewBox={viewBox}
            >
                <defs>
                    <linearGradient id={dayArcId} x1="20%" x2="80%">
                        <stop
                            offset="0%"
                            stopColor="#f59e0b"
                            stopOpacity="0.2"
                        />
                        <stop
                            offset="50%"
                            stopColor="#facc15"
                            stopOpacity="1"
                        />
                        <stop
                            offset="100%"
                            stopColor="#f59e0b"
                            stopOpacity="0.2"
                        />
                    </linearGradient>
                    <linearGradient id={nightArcId} x1="0%" x2="100%">
                        <stop
                            offset="0%"
                            stopColor="#bfdbfe"
                            stopOpacity="0.65"
                        />
                        <stop
                            offset="50%"
                            stopColor="#93c5fd"
                            stopOpacity="0.25"
                        />
                        <stop
                            offset="100%"
                            stopColor="#bfdbfe"
                            stopOpacity="0.65"
                        />
                    </linearGradient>
                </defs>
                <path
                    d="M20 24 Q50 5 80 24"
                    fill="none"
                    stroke={`url(#${dayArcId})`}
                    strokeLinecap="round"
                    strokeWidth="4"
                    vectorEffect="non-scaling-stroke"
                />
                {/* The night runs on past both ends of the band. */}
                <path
                    d={`M80 24 Q90 16 ${100 + inset} 16 M${-inset} 16 Q10 16 20 24`}
                    fill="none"
                    stroke={`url(#${nightArcId})`}
                    strokeLinecap="round"
                    strokeWidth="3"
                    vectorEffect="non-scaling-stroke"
                />
                {timeTicks.map((tick) => (
                    <line
                        key={tick}
                        opacity="0.55"
                        x1={tick * 100}
                        x2={tick * 100}
                        y1="25"
                        y2="27"
                        stroke="currentColor"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
                <line
                    x1={-inset}
                    x2={100 + inset}
                    y1="24"
                    y2="24"
                    stroke="currentColor"
                    strokeDasharray="2 5"
                    strokeOpacity="0.3"
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                />
            </svg>
            {timeTicks.map((tick) => {
                const label = toBandPercent(tick * 100, 0, compact);
                return (
                    <span
                        key={tick}
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-0.5 text-[0.625rem] font-semibold leading-none tabular-nums opacity-60"
                        style={{
                            left: `${label.left}%`,
                            transform: `translateX(${tickLabelTranslate(tick, compact)})`,
                        }}
                    >
                        {formatTimeOfDayLabel(tick)}
                    </span>
                );
            })}
            <span
                aria-hidden="true"
                className={cx(
                    'pointer-events-none absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition-[left,top] duration-100 ease-out motion-reduce:transition-none',
                    isDaytime
                        ? 'size-4 bg-[#fde68a] shadow-[0_0_0_3px_#f59e0b,0_0_12px_4px_rgb(245_158_11_/_0.55)]'
                        : 'size-4 overflow-hidden bg-[#dbeafe] shadow-[0_0_8px_2px_rgb(191_219_254_/_0.45)]',
                )}
                data-time-of-day-marker="true"
                style={{ left: `${marker.left}%`, top: `${marker.top}%` }}
            >
                {isDaytime ? null : (
                    <span className="absolute top-[-15%] left-[30%] size-[90%] rounded-full bg-current opacity-20" />
                )}
            </span>
        </>
    );

    if (isInteractive) {
        return (
            <div
                {...props}
                aria-label="Doba dana"
                aria-valuemax={24}
                aria-valuemin={0}
                aria-valuenow={Math.round(clampedTimeOfDay * 24 * 100) / 100}
                aria-valuetext={formatTimeOfDayLabel(clampedTimeOfDay)}
                className={containerClassName}
                data-time-of-day-visualization="true"
                onKeyDown={handleKeyDown}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                role="slider"
                tabIndex={0}
            >
                {visualization}
            </div>
        );
    }

    return (
        <div
            {...props}
            aria-label="Doba dana"
            className={containerClassName}
            data-time-of-day-visualization="true"
            role="img"
        >
            {visualization}
        </div>
    );
}
