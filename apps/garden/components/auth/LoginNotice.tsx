import { gameToneClassName } from '@gredice/game/game-pieces';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import styles from './LoginModal.module.css';

/** A problem with signing in, as a ripe-red game panel with a "!" token. */
export function LoginNotice({ children }: { children: ReactNode }) {
    return (
        <div
            className={cx(gameToneClassName, styles.notice)}
            data-tone="ripe"
            role="alert"
        >
            <span aria-hidden className={styles.noticeMark}>
                !
            </span>
            <span className="min-w-0">{children}</span>
        </div>
    );
}
