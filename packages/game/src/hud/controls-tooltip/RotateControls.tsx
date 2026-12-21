import styles from './ControlsTooltip.module.css';
import { RotateButton } from './RotateButton';
import type { ControlsDemo, RotateDirection } from './types';

export type RotateControlsProps = {
    activeDirection?: RotateDirection;
    /** Presses the keys with the help card's rotate demonstration. */
    demo?: Extract<ControlsDemo, 'rotate'>;
    showKeyHints: boolean;
};

export function RotateControls({
    activeDirection,
    demo,
    showKeyHints,
}: RotateControlsProps) {
    return (
        <div
            className={`${styles.rotateKeys} flex items-center gap-1.5`}
            data-demo={demo}
        >
            <RotateButton
                direction="cw"
                activeDirection={activeDirection}
                keyLabel={showKeyHints ? 'Q' : ''}
            />
            <RotateButton
                direction="ccw"
                activeDirection={activeDirection}
                keyLabel={showKeyHints ? 'W' : ''}
            />
        </div>
    );
}
