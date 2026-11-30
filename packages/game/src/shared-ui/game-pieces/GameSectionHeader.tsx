import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import styles from './GameSettings.module.css';

/**
 * The title of an overview page: its game icon and a heavy heading. Hidden
 * on phones, where the section select above the page already names it.
 * Pass the icon with `aria-hidden`, since the title names the page.
 */
export function GameSectionHeader({
    children,
    className,
    icon,
}: {
    /** The title of the page. */
    children: ReactNode;
    className?: string;
    /** The artwork, usually a game icon from `@gredice/ui/GameIcons`. */
    icon?: ReactNode;
}) {
    return (
        <h4
            className={cx(styles.header, 'hidden md:flex', className)}
            data-game-section-header=""
        >
            {icon}
            {children}
        </h4>
    );
}
