import type { ReactNode } from 'react';

/**
 * A framed row of large figures with short labels, as under the landing
 * hero. Two columns on phones, four from `lg`.
 */
export function FactStrip({
    label,
    facts,
}: {
    /** Accessible name of the section, e.g. "Gredice u brojkama". */
    label: string;
    facts: {
        key: string;
        value: ReactNode;
        label: string;
        /**
         * For a long figure such as "30x30 cm": one step smaller on phones,
         * so it stays on one line in a two-column cell.
         */
        compact?: boolean;
    }[];
}) {
    return (
        <section aria-label={label}>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-border lg:grid-cols-4">
                {facts.map((fact) => (
                    <div
                        key={fact.key}
                        className="flex flex-col-reverse justify-end gap-1 bg-card p-5 sm:p-6"
                    >
                        <dt className="text-sm text-secondary-foreground">
                            {fact.label}
                        </dt>
                        <dd className="m-0 font-[family-name:var(--font-montserrat)] text-3xl font-medium tabular-nums sm:text-4xl">
                            {fact.compact ? (
                                <span className="whitespace-nowrap max-sm:text-2xl">
                                    {fact.value}
                                </span>
                            ) : (
                                fact.value
                            )}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
