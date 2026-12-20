import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { gameRiseInClassName } from '../../../shared-ui/game-motion';
import styles from './RaisedBedDialogNotice.module.css';

/**
 * Around a notice that shows up in a dialog after an action: it rises in
 * and its room eases open. Key it by the message, so a new one arrives
 * again. The notice keeps its own role (`alert`, `status`).
 */
export function RaisedBedDialogNotice({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <div className={cx(styles.notice, className)}>
            <div className={gameRiseInClassName}>{children}</div>
        </div>
    );
}
