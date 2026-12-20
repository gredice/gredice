import { Check, Close } from '@gredice/ui/icons';
import { Progress } from '@gredice/ui/Progress';
import { cx } from '@gredice/ui/utils';
import { Fragment, type HTMLAttributes, type ReactNode } from 'react';
import { gamePopClassName } from '../../shared-ui/game-motion';

export type SegmentedProgressProps = {
    segments: {
        value: number;
        indeterminate?: boolean;
        highlighted?: boolean;
        failed?: boolean;
        label?: string;
        icon?: ReactNode;
        title?: string;
        onClick?: () => void;
    }[];
} & HTMLAttributes<HTMLDivElement>;

export function SegmentedProgress({
    className,
    segments,
    ...rest
}: SegmentedProgressProps) {
    return (
        <div className={cx('flex relative', className)} {...rest}>
            {segments.map((segment, index) => {
                const CircleComponent = segment.onClick ? 'button' : 'div';

                return (
                    <Fragment key={segment.label ?? index}>
                        <Progress
                            // biome-ignore lint/suspicious/noArrayIndexKey: Using array index as key is acceptable here
                            key={index}
                            value={segment.value}
                            indeterminate={segment.indeterminate}
                            className={cx(
                                'h-2',
                                index !== 0 &&
                                    index !== segments.length - 1 &&
                                    'rounded-none',
                                index === 0 && 'rounded-r-none',
                                index === segments.length - 1 &&
                                    'rounded-l-none',
                            )}
                            trackClassName={cx(
                                'bg-green-500',
                                segment.indeterminate &&
                                    'origin-left animate-progress bg-green-300',
                            )}
                        />
                        <CircleComponent
                            onClick={segment.onClick}
                            type={segment.onClick ? 'button' : undefined}
                            title={segment.title}
                            className={cx(
                                'relative size-4 rounded-full -ml-1 -mt-1 bg-background border-2 border-tertiary shrink-0 z-10',
                                segment.value >= 100 &&
                                    !segment.failed &&
                                    'bg-green-500 border-green-600',
                                segment.failed &&
                                    'bg-red-500/10 border-red-400',
                                segment.indeterminate && 'border-none',
                                segment.onClick &&
                                    'cursor-pointer hover:outline outline-offset-1 outline-2',
                            )}
                        >
                            <div
                                className={cx(
                                    'absolute inset-0 flex items-center justify-center',
                                    (segment.highlighted ||
                                        segment.indeterminate) &&
                                        'border-green-500 border-2 rounded-full',
                                    // Loading pulses while it lasts; the
                                    // current step only draws the eye three
                                    // times, then stays still.
                                    segment.indeterminate
                                        ? 'animate-pulse motion-reduce:animate-none'
                                        : segment.highlighted &&
                                              'motion-safe:animate-[pulse_2s_cubic-bezier(0.4,0,0.6,1)_3]',
                                )}
                            >
                                {segment.failed ? (
                                    <Close className="size-3 text-red-500" />
                                ) : (
                                    // Pops in when the step completes (it
                                    // returns from `hidden`).
                                    <Check
                                        className={cx(
                                            'size-3 text-white',
                                            gamePopClassName,
                                            segment.value < 100 && 'hidden',
                                        )}
                                    />
                                )}
                            </div>
                            {(segment.label || segment.icon) && (
                                <div className="absolute top-full left-1/2 min-w-max -translate-x-1/2 transform select-none pt-1 text-center text-xs whitespace-nowrap">
                                    {segment.icon ?? segment.label}
                                </div>
                            )}
                        </CircleComponent>
                    </Fragment>
                );
            })}
        </div>
    );
}
