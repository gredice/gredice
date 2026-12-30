import { cx } from '@gredice/ui/utils';

const unavailableLabel = 'Broj trenutačno nije dostupan';

/**
 * How many items wait behind a link. Zero shows nothing. A count that failed to
 * load (`null`) shows a "?", so that it is not mistaken for zero.
 */
export function NavBadge({
    count,
    className,
}: {
    count: number | null | undefined;
    className?: string;
}) {
    if (count === undefined || count === 0) return null;

    return (
        <span
            title={count === null ? unavailableLabel : undefined}
            className={cx(
                'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-primary-foreground text-xs font-medium',
                count === null && 'border bg-background text-muted-foreground',
                className,
            )}
        >
            {count ?? (
                <>
                    <span aria-hidden>?</span>
                    <span className="sr-only">{unavailableLabel}</span>
                </>
            )}
        </span>
    );
}
