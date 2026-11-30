import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import styles from './GameSettings.module.css';

/**
 * A row of a settings card: an optional medallion or icon, what the
 * setting is, a helper line, and its control on the right. The row does
 * not label the control: give the control its own accessible name.
 */
export function GameSettingsRow({
    align = 'center',
    children,
    className,
    description,
    descriptionId,
    icon,
    label,
    labelId,
}: {
    /** Where the icon and the control sit beside a tall text block. */
    align?: 'center' | 'start';
    /** The control of the setting, on the right of the row. */
    children?: ReactNode;
    className?: string;
    /** Helper lines under the label. */
    description?: ReactNode;
    /**
     * An id for the helper lines, to describe the control with
     * `aria-describedby`.
     */
    descriptionId?: string;
    /** A medallion or icon on the left of the row. */
    icon?: ReactNode;
    label: ReactNode;
    /** An id for the label, to name the control with `aria-labelledby`. */
    labelId?: string;
}) {
    return (
        <div
            className={cx(
                styles.row,
                align === 'start' && 'items-start',
                className,
            )}
            data-game-settings-row=""
        >
            {icon}
            <div className={styles.rowText}>
                <span className={styles.label} id={labelId}>
                    {label}
                </span>
                {description ? (
                    <span className={styles.hint} id={descriptionId}>
                        {description}
                    </span>
                ) : null}
            </div>
            {children}
        </div>
    );
}
