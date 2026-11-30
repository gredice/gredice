import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

/**
 * The empty state of a HUD list: a centred game icon, a short bold line,
 * an optional muted detail line and optional actions. Pass the icon with
 * `aria-hidden`, since the title names the state.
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
            <span className="mb-1 flex size-12 items-center justify-center [&>svg]:size-12 [&>svg]:shrink-0">
                {icon}
            </span>
            <Typography
                level="body2"
                className="font-extrabold"
                data-game-empty-state-title=""
            >
                {title}
            </Typography>
            {description && (
                <Typography
                    level="body3"
                    className="font-semibold text-muted-foreground"
                >
                    {description}
                </Typography>
            )}
            {children && <div className="mt-2">{children}</div>}
        </div>
    );
}
