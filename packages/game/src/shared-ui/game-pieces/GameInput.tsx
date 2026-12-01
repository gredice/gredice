import { Input, type InputProps } from '@gredice/ui/Input';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useId } from 'react';
import styles from './GameSettings.module.css';

/**
 * An input well: the `@gredice/ui` input cut into the settings card it
 * stands on, 44 px tall, with a heavy label above and an optional helper
 * line below. The label names the input and the helper line describes it.
 */
export function GameInput({
    className,
    description,
    id,
    label,
    name,
    ...rest
}: Omit<InputProps, 'fullWidth' | 'helperText' | 'label' | 'variant'> & {
    /** A helper line under the input. */
    description?: ReactNode;
    label?: ReactNode;
}) {
    const generatedId = useId();
    const inputId = id ?? name ?? generatedId;
    const descriptionId = description ? `${inputId}-hint` : undefined;

    return (
        <div className={cx(styles.field, className)} data-game-input="">
            {label ? (
                <label className={styles.fieldLabel} htmlFor={inputId}>
                    {label}
                </label>
            ) : null}
            <Input
                aria-describedby={descriptionId}
                className={styles.fieldWell}
                fullWidth
                id={inputId}
                name={name}
                {...rest}
            />
            {description ? (
                <span className={styles.hint} id={descriptionId}>
                    {description}
                </span>
            ) : null}
        </div>
    );
}
