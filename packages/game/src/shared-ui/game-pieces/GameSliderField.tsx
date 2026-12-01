import { cx } from '@gredice/ui/utils';
import type { ComponentProps, ReactNode } from 'react';
import styles from './GameSettings.module.css';
import { GameSlider } from './GameSlider';

/**
 * A slider under its label, with the current value read out on the right
 * of the label. The label also names the slider.
 */
export function GameSliderField({
    className,
    label,
    valueLabel,
    ...rest
}: Omit<ComponentProps<typeof GameSlider>, 'aria-label' | 'className'> & {
    className?: string;
    /** Names the slider and is shown above it. */
    label: string;
    /** The current value as text, like "75%". */
    valueLabel?: ReactNode;
}) {
    return (
        <div className={cx('flex min-w-0 flex-col', className)}>
            <div className="flex items-baseline justify-between gap-3">
                <span className={styles.label}>{label}</span>
                {valueLabel === undefined ? null : (
                    <span className={styles.value}>{valueLabel}</span>
                )}
            </div>
            <GameSlider aria-label={label} {...rest} />
        </div>
    );
}
