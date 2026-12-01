import { Checkbox, type CheckboxProps } from '@gredice/ui/Checkbox';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useId } from 'react';
import { type GameTone, gameToneClassName } from './GamePieces';
import styles from './GameSettings.module.css';

/**
 * A candy checkbox with its label: the `@gredice/ui` checkbox as a chunky
 * box that fills with its tone and a heavy tick. The label, with an
 * optional helper line under it, names the checkbox and toggles it; the
 * row is 44 px tall.
 */
export function GameCheckbox({
    className,
    description,
    id,
    label,
    tone = 'grass',
    ...rest
}: Omit<CheckboxProps, 'label' | 'variant'> & {
    /** A helper line under the label. It describes the checkbox. */
    description?: ReactNode;
    label: ReactNode;
    /** The colour of the box while it is checked. */
    tone?: GameTone;
}) {
    const generatedId = useId();
    const checkboxId = id ?? generatedId;
    const descriptionId = description ? `${checkboxId}-hint` : undefined;

    return (
        <div
            className={cx('flex min-w-0 items-center gap-3', className)}
            data-game-checkbox=""
        >
            <Checkbox
                aria-describedby={descriptionId}
                className={cx(gameToneClassName, styles.checkbox)}
                data-tone={tone}
                id={checkboxId}
                {...rest}
            />
            <label className={styles.checkLabel} htmlFor={checkboxId}>
                <span className={styles.label}>{label}</span>
                {description ? (
                    <span className={styles.hint} id={descriptionId}>
                        {description}
                    </span>
                ) : null}
            </label>
        </div>
    );
}
