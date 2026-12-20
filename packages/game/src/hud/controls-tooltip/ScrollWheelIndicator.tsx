import { cx } from '@gredice/ui/utils';
import styles from './ControlsTooltip.module.css';
import { MouseIcon } from './MouseIcon';

export type ScrollWheelIndicatorProps = {
    isZoomingIn: boolean;
    progress: number;
};

export function ScrollWheelIndicator({
    isZoomingIn,
    progress,
}: ScrollWheelIndicatorProps) {
    return (
        <div className="flex items-center gap-2.5">
            <div className="relative">
                <MouseIcon active="wheel" wheelOffset={(progress - 0.5) * 4} />
                <svg
                    viewBox="0 0 8 16"
                    className={cx(
                        styles.accentStroke,
                        'absolute -right-2.5 top-1/2 h-4 w-2 -translate-y-1/2',
                    )}
                    strokeWidth="2"
                    fill="none"
                    aria-hidden="true"
                >
                    <polyline
                        points="1.5,5 4,2 6.5,5"
                        className={
                            isZoomingIn
                                ? 'opacity-100'
                                : 'opacity-30 transition-opacity'
                        }
                    />
                    <polyline
                        points="1.5,11 4,14 6.5,11"
                        className={
                            isZoomingIn
                                ? 'opacity-30 transition-opacity'
                                : 'opacity-100'
                        }
                    />
                </svg>
            </div>
            <div className="flex items-center gap-1">
                <span
                    className={styles.sign}
                    data-active={isZoomingIn ? undefined : 'true'}
                >
                    -
                </span>
                <div className={cx(styles.groove, 'h-2 w-7')}>
                    <div
                        className={cx(
                            styles.grooveFill,
                            'h-full transition-[width] duration-100 motion-reduce:transition-none',
                        )}
                        style={{ width: `${progress * 100}%` }}
                    />
                </div>
                <span
                    className={styles.sign}
                    data-active={isZoomingIn ? 'true' : undefined}
                >
                    +
                </span>
            </div>
        </div>
    );
}
