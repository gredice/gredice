import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { gameSocketClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';

export type VisualizationSectionProps = {
    title: string;
    label: string;
    cube: ReactNode;
    controls: ReactNode;
};

/**
 * One help column: the cube standing in a socket, a tray with the input
 * pieces, then the action and its gesture.
 */
export function VisualizationSection({
    title,
    label,
    cube,
    controls,
}: VisualizationSectionProps) {
    return (
        <div className="min-w-0">
            <div
                className={cx(
                    gameSocketClassName,
                    styles.stage,
                    'h-14 lg:h-16',
                )}
            >
                {cube}
            </div>
            <div
                className={cx(
                    styles.tray,
                    'mt-2 flex h-11 items-center justify-center px-2 lg:h-12',
                )}
            >
                {controls}
            </div>
            <p
                className={cx(
                    styles.title,
                    'mt-1.5 truncate px-0.5 text-center text-[11px] leading-tight',
                )}
            >
                {title}
            </p>
            <p
                className={cx(
                    styles.hint,
                    'truncate px-0.5 text-center text-[10px] leading-tight',
                )}
            >
                {label}
            </p>
        </div>
    );
}
