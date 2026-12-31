import { cx } from '@gredice/ui/utils';

/** Dots with a wide marker on the current page; its title is announced. */
export function NewYearRecapProgress({
    count,
    index,
    title,
}: {
    count: number;
    index: number;
    title: string | null | undefined;
}) {
    return (
        <div className="flex h-3 shrink-0 items-center justify-center md:h-5">
            {count > 1 ? (
                <span
                    aria-hidden
                    className="relative flex h-2 items-center gap-1.5 pr-3.5"
                    data-new-year-recap-dots
                >
                    {Array.from({ length: count }, (_, dot) => (
                        <span
                            className={cx(
                                'size-2 rounded-full bg-foreground/25 transition-transform duration-200 ease-out motion-reduce:transition-none',
                                dot > index && 'translate-x-3.5',
                            )}
                            // biome-ignore lint/suspicious/noArrayIndexKey: A dot is its place in the row.
                            key={dot}
                        />
                    ))}
                    <span
                        className="absolute left-0 h-2 w-5.5 rounded-full bg-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
                        style={{
                            // One dot and one gap for every page before it.
                            transform: `translateX(${index * 0.875}rem)`,
                        }}
                    />
                </span>
            ) : null}
            <span aria-atomic="true" aria-live="polite" className="sr-only">
                {title ? `${title}. Stranica ${index + 1} od ${count}.` : null}
            </span>
        </div>
    );
}
