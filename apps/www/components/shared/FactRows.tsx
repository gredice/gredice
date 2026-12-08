/**
 * Short term and value rows, for the media side of a timeline step: what
 * the step costs, how far ahead it is scheduled and the like.
 */
export function FactRows({
    rows,
}: {
    rows: { term: string; value: string }[];
}) {
    return (
        <dl className="m-0 flex flex-col gap-2.5">
            {rows.map((row) => (
                <div
                    key={row.term}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-xl bg-muted px-5 py-3.5 dark:bg-accent"
                >
                    <dt className="text-secondary-foreground">{row.term}</dt>
                    <dd className="m-0 font-[family-name:var(--font-montserrat)] text-lg font-medium sm:text-xl">
                        {row.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
