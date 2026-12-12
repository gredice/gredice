import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

// Extend the sticky surface across the drawer padding and phone safe area.
export function ScheduleDialogFooter({
    children,
    className,
    buttons = false,
}: {
    children: ReactNode;
    className?: string;
    buttons?: boolean;
}) {
    return (
        <div
            className={cx(
                'sticky bottom-0 z-10 border-t bg-background pt-3 pb-1 shadow-[0_calc(var(--farm-safe-area-bottom)+1.5rem)_0_hsl(var(--background))] empty:hidden',
                buttons &&
                    'grid grid-cols-[auto_1fr] gap-2 [&>button]:min-h-11 [&>button]:rounded-xl [&>button]:px-2 [&>button]:text-sm',
                className,
            )}
        >
            {children}
        </div>
    );
}
