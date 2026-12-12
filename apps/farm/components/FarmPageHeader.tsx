import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

export function FarmPageHeader({
    title,
    titleId,
    titleClassName,
    subtitle,
    back,
    actions,
    className,
}: {
    title: ReactNode;
    titleId?: string;
    titleClassName?: string;
    subtitle?: ReactNode;
    back?: ReactNode;
    actions?: ReactNode;
    className?: string;
}) {
    return (
        <header
            className={cx(
                'flex min-h-12 min-w-0 flex-wrap items-center justify-between gap-2',
                className,
            )}
        >
            <div className="flex min-w-0 max-w-full flex-[1_1_min-content] items-center gap-2">
                {back}
                <div className="min-w-0">
                    <h1
                        id={titleId}
                        className={cx(
                            'text-[1.55rem] font-bold leading-tight tracking-tight max-[359px]:text-[1.35rem] min-[960px]:text-[2rem] [overflow-wrap:break-word]',
                            titleClassName,
                        )}
                    >
                        {title}
                    </h1>
                    {subtitle != null && (
                        <div className="mt-0.5 text-[0.8125rem] text-muted-foreground [overflow-wrap:anywhere]">
                            {subtitle}
                        </div>
                    )}
                </div>
            </div>
            {actions && (
                <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
                    {actions}
                </div>
            )}
        </header>
    );
}
