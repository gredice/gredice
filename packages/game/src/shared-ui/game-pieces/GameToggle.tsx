import { Switch, type SwitchProps } from '@gredice/ui/Switch';
import { cx } from '@gredice/ui/utils';
import { type GameTone, gameToneClassName } from './GamePieces';
import styles from './GameSettings.module.css';

/**
 * A candy toggle: the `@gredice/ui` switch as a well with a knob that
 * slides onto a face in its tone. It keeps the switch role, state and
 * keyboard support, and a 44 px hit target around the track. Name it with
 * `aria-label` or `aria-labelledby`.
 */
export function GameToggle({
    className,
    tone = 'grass',
    ...rest
}: Omit<SwitchProps, 'description' | 'label' | 'size'> & {
    /** The colour of the track while the toggle is on. */
    tone?: GameTone;
}) {
    return (
        <Switch
            className={cx(gameToneClassName, styles.toggle, className)}
            data-game-toggle=""
            data-tone={tone}
            {...rest}
        />
    );
}
