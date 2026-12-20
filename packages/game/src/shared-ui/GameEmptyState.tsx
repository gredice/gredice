import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import {
    gameMotionIndex,
    gamePopClassName,
    gameRiseInClassName,
} from './game-motion/gameMotionClassNames';

/**
 * The empty state of a HUD list: a centred game icon, a short bold line,
 * an optional muted detail line and optional actions. Pass the icon with
 * `aria-hidden`, since the title names the state. The icon pops in and the
 * lines follow it.
 */
export function GameEmptyState({
    icon,
    title,
    description,
    children,
    className,
}: {
    icon: ReactNode;
    title: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cx(
                'flex flex-col items-center gap-1 px-4 py-6 text-center',
                className,
            )}
            data-game-empty-state=""
        >
            <span
                className={cx(
                    'mb-1 flex size-12 items-center justify-center [&>svg]:size-12 [&>svg]:shrink-0',
                    gamePopClassName,
                )}
            >
                {icon}
            </span>
            <Typography
                level="body2"
                className={cx('font-extrabold', gameRiseInClassName)}
                data-game-empty-state-title=""
                style={gameMotionIndex(1)}
            >
                {title}
            </Typography>
            {description && (
                <Typography
                    level="body3"
                    className={cx(
                        'font-semibold text-muted-foreground',
                        gameRiseInClassName,
                    )}
                    style={gameMotionIndex(2)}
                >
                    {description}
                </Typography>
            )}
            {children && (
                <div
                    className={cx('mt-2', gameRiseInClassName)}
                    style={gameMotionIndex(3)}
                >
                    {children}
                </div>
            )}
        </div>
    );
}
