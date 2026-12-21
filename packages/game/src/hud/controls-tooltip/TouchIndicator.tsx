import { cx } from '@gredice/ui/utils';
import type { CSSProperties } from 'react';
import styles from './ControlsTooltip.module.css';
import type { ControlsDemo } from './types';

export type TouchIndicatorProps = {
    touchX?: number;
    touchY?: number;
    /** Slides the fingertip with the help card's pan demonstration. */
    demo?: Extract<ControlsDemo, 'pan'>;
};

type TouchStyle = CSSProperties & { '--touch-x': string; '--touch-y': string };

/** A grass fingertip sliding along a cross of drag guides. */
export function TouchIndicator({
    demo,
    touchX = 0,
    touchY = 0,
}: TouchIndicatorProps) {
    const style: TouchStyle | undefined = demo
        ? undefined
        : {
              '--touch-x': `${touchX.toString()}px`,
              '--touch-y': `${touchY.toString()}px`,
          };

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
                className={cx(
                    styles.touchPoint,
                    'absolute flex size-5 items-center justify-center',
                )}
                data-demo={demo}
                style={style}
            >
                <div
                    className={cx(styles.fingertipRing, 'absolute size-full')}
                />
                <div className={cx(styles.fingertip, 'size-3.5')} />
            </div>
        </div>
    );
}
