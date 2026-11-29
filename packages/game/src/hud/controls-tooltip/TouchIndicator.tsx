import { cx } from '@gredice/ui/utils';
import styles from './ControlsTooltip.module.css';

export type TouchIndicatorProps = { touchX: number; touchY?: number };

/** A grass fingertip sliding along a cross of drag guides. */
export function TouchIndicator({ touchX, touchY = 0 }: TouchIndicatorProps) {
    return (
        <div className="relative flex h-8 w-16 shrink-0 items-center justify-center">
            <div
                className={cx(
                    styles.guideX,
                    'absolute left-1.5 right-1.5 top-1/2 h-0.5 -translate-y-1/2',
                )}
            />
            <div
                className={cx(
                    styles.guideY,
                    'absolute bottom-1 top-1 left-1/2 w-0.5 -translate-x-1/2',
                )}
            />
            <div
                className="absolute flex size-5 items-center justify-center"
                style={{
                    transform: `translate(${touchX}px, ${touchY}px)`,
                    transition: 'transform 80ms linear',
                }}
            >
                <div
                    className={cx(
                        styles.fingertipRing,
                        'absolute size-full motion-safe:animate-ping',
                    )}
                />
                <div className={cx(styles.fingertip, 'size-3.5')} />
            </div>
        </div>
    );
}
