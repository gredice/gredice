import { cx } from '@gredice/ui/utils';
import type { CSSProperties } from 'react';
import styles from './ControlsTooltip.module.css';
import type { ControlsDemo } from './types';

export type PinchGestureProps = {
    spread?: number;
    /** Pinches with the help card's zoom demonstration. */
    demo?: Extract<ControlsDemo, 'zoom'>;
};

type PinchStyle = CSSProperties & { '--pinch-spread': number };
type FingerStyle = CSSProperties & { '--pinch-side': number };

const fingerSides: FingerStyle[] = [
    { '--pinch-side': -1 },
    { '--pinch-side': 1 },
];

/**
 * Two grass fingertips pinching or spreading, with accent arrows that
 * point the way they move.
 */
export function PinchGesture({ demo, spread = 0.5 }: PinchGestureProps) {
    const style: PinchStyle | undefined = demo
        ? undefined
        : { '--pinch-spread': spread };

    return (
        <div
            className={cx(
                styles.pinch,
                'relative flex h-8 w-16 shrink-0 items-center justify-center',
            )}
            data-demo={demo}
            style={style}
        >
            <svg
                viewBox="0 0 36 12"
                className={cx(styles.accentStroke, 'absolute h-3 w-9')}
                strokeWidth="1.75"
                fill="none"
                aria-hidden="true"
            >
                <g className={styles.pinchOpening}>
                    <line x1="16" y1="6" x2="5" y2="6" />
                    <polyline points="9,3 5,6 9,9" />
                    <line x1="20" y1="6" x2="31" y2="6" />
                    <polyline points="27,3 31,6 27,9" />
                </g>
                <g className={styles.pinchClosing}>
                    <line x1="5" y1="6" x2="15" y2="6" />
                    <polyline points="11,3 15,6 11,9" />
                    <line x1="31" y1="6" x2="21" y2="6" />
                    <polyline points="25,3 21,6 25,9" />
                </g>
            </svg>
            {fingerSides.map((side) => (
                <div
                    key={side['--pinch-side'] > 0 ? 'right' : 'left'}
                    className={cx(
                        styles.pinchFinger,
                        'absolute flex size-4 items-center justify-center',
                    )}
                    style={side}
                >
                    <div
                        className={cx(
                            styles.fingertipRing,
                            'absolute size-full',
                        )}
                    />
                    <div className={cx(styles.fingertip, 'size-3')} />
                </div>
            ))}
        </div>
    );
}
