import { cx } from '@gredice/ui/utils';
import type { CSSProperties, HTMLAttributes } from 'react';
import styles from './GameMotion.module.css';

const digitPattern = /\d/;

/**
 * A number that rolls to its new value, digit by digit, like a counter:
 * balances, totals and prices. Pass the text as it should read
 * (`"2.500"`, `"12,40 €"`); every digit rolls and everything else stands
 * still. The text itself stays in the DOM for screen readers, tests and
 * copying; the rolling digits are decorative. Use tabular figures on the
 * parent so the width holds.
 *
 * With `rollIn` the digits also roll up from zero when the number first
 * shows, for an amount that is being awarded. The text is the final value
 * from the start, so a live region announces it once.
 */
export function GameCount({
    className,
    rollIn,
    value,
    ...rest
}: {
    rollIn?: boolean;
    value: string;
} & Omit<HTMLAttributes<HTMLSpanElement>, 'children'>) {
    const characters = Array.from(value);
    return (
        <span
            className={cx(styles.count, className)}
            data-count-roll-in={rollIn ? '' : undefined}
            data-game-count=""
            {...rest}
        >
            <span className={styles.countText}>{value}</span>
            <span aria-hidden className={styles.countRoll}>
                {characters.map((character, index) => {
                    // Keyed from the end, so the ones stay the ones when the
                    // number gains or loses a digit.
                    const key = characters.length - index;
                    if (!digitPattern.test(character)) {
                        return (
                            <span
                                className={styles.countMark}
                                data-mark={character}
                                key={`mark-${key}`}
                            />
                        );
                    }
                    const style: CSSProperties & { '--count-digit': number } = {
                        '--count-digit': Number(character),
                    };
                    return (
                        <span
                            className={styles.countDigit}
                            key={`digit-${key}`}
                            style={style}
                        />
                    );
                })}
            </span>
        </span>
    );
}
