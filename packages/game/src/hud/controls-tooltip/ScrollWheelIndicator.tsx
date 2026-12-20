import { cx } from '@gredice/ui/utils';
import type { CSSProperties } from 'react';
import styles from './ControlsTooltip.module.css';
import { MouseIcon } from './MouseIcon';
import type { ControlsDemo } from './types';

export type ScrollWheelIndicatorProps = {
    isZoomingIn?: boolean;
    progress?: number;
    /** Scrolls with the help card's zoom demonstration. */
    demo?: Extract<ControlsDemo, 'zoom'>;
};

type ZoomStyle = CSSProperties & {
    '--zoom-progress': number;
    '--zoom-in': number;
};

/**
 * The mouse wheel scrolling, an arrow for the way it turns and a track
 * that fills as the garden zooms in. The arrow, the `+` or `-` and the
 * track follow `progress` (or the demonstration) in the stylesheet.
 */
export function ScrollWheelIndicator({
    demo,
    isZoomingIn,
    progress = 0.5,
}: ScrollWheelIndicatorProps) {
    const style: ZoomStyle | undefined = demo
        ? undefined
        : {
              '--zoom-progress': progress,
              '--zoom-in': (isZoomingIn ?? progress > 0.5) ? 1 : 0,
          };

    return (
        <div
            className={cx(styles.scrollWheel, 'flex items-center gap-2.5')}
            data-demo={demo}
            style={style}
        >
            <div className="relative">
                <MouseIcon active="wheel" />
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
                        className={styles.zoomInArrow}
                    />
                    <polyline
                        points="1.5,11 4,14 6.5,11"
                        className={styles.zoomOutArrow}
                    />
                </svg>
            </div>
            <div className="flex items-center gap-1">
                <span className={cx(styles.sign, styles.zoomOutSign)}>-</span>
                <div className={cx(styles.groove, 'h-2 w-7')}>
                    <div className={cx(styles.grooveFill, styles.zoomFill)} />
                </div>
                <span className={cx(styles.sign, styles.zoomInSign)}>+</span>
            </div>
        </div>
    );
}
