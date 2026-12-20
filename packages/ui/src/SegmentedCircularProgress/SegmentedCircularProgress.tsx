import type React from 'react';
import type { PropsWithChildren } from 'react';

export interface SegmentedCircularProgressSegment {
    percentage: number; // 0-100
    color: string; // Tailwind class for stroke color, e.g. 'stroke-blue-500'
    pulse?: boolean;
    trackColor?: string; // Tailwind class for track color, e.g. 'stroke-blue-100'
    borderColor?: string; // Tailwind class for border/outline color, e.g. 'stroke-blue-500'
    value?: number; // Optional value to display for this segment
}

export type SegmentedCircularProgressProps = PropsWithChildren<{
    size?: number; // px
    strokeWidth?: number;
    segments: SegmentedCircularProgressSegment[];
}>;

export const SegmentedCircularProgress: React.FC<
    SegmentedCircularProgressProps
> = ({ children, size = 80, strokeWidth = 2, segments }) => {
    const radius = 18 - strokeWidth / 2;
    const center = 18;
    const circumference = 2 * Math.PI * radius;
    const segmentSpacing = strokeWidth * 1.5;

    // Calculate start offset for each segment
    let offset = 0;
    return (
        <div
            className="relative shrink-0 -rotate-[80deg]"
            style={{ width: size, height: size }}
        >
            {segments.map((segment, i) => {
                const trackLength =
                    (segment.percentage / 100) * circumference - segmentSpacing;
                const trackDashArray = `${trackLength} ${circumference - trackLength}`;

                const valuePercentage = segment.percentage / 100;
                const valueLength = Math.max(
                    0,
                    (((segment.value !== undefined
                        ? Math.max(0, Math.min(100, segment.value))
                        : 0) *
                        valuePercentage) /
                        100) *
                        circumference -
                        segmentSpacing,
                );
                const valueDashArray = `${valueLength} ${circumference - valueLength}`;

                const dashOffset = -offset; // Add space between segments
                offset += trackLength + segmentSpacing; // Add space between segments
                return (
                    <svg
                        // biome-ignore lint/suspicious/noArrayIndexKey: Using array index as key is acceptable here
                        key={i}
                        width={size}
                        height={size}
                        viewBox="0 0 36 36"
                        className="absolute inset-0 block pointer-events-none"
                    >
                        <title>{segment.value}</title>
                        {segment.trackColor && (
                            <circle
                                cx={center}
                                cy={center}
                                r={radius}
                                fill="none"
                                className={
                                    segment.borderColor ?? segment.trackColor
                                }
                                strokeLinecap="round"
                                strokeWidth={strokeWidth}
                                strokeDasharray={trackDashArray}
                                strokeDashoffset={dashOffset}
                            />
                        )}
                        {/* Optional outline/border for the segment track */}
                        <circle
                            cx={center}
                            cy={center}
                            r={radius}
                            fill="none"
                            className={segment.trackColor}
                            strokeLinecap="round"
                            strokeWidth={Math.max(1, strokeWidth / 1.5)}
                            strokeDasharray={trackDashArray}
                            strokeDashoffset={dashOffset}
                        />
                        {Boolean(segment.value) && (
                            <circle
                                cx={center}
                                cy={center}
                                r={radius}
                                fill="none"
                                // A pulse draws the eye three times, then holds still.
                                className={`${segment.color} ${segment.pulse ? 'animate-pulse [animation-iteration-count:3] motion-reduce:animate-none' : ''}`}
                                strokeLinecap="round"
                                strokeWidth={strokeWidth}
                                strokeDasharray={valueDashArray}
                                strokeDashoffset={dashOffset}
                            />
                        )}
                    </svg>
                );
            })}
            {children && (
                <div className="absolute rotate-[80deg] inset-0 flex items-center justify-center pointer-events-none">
                    {children}
                </div>
            )}
        </div>
    );
};
