import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';

/** One season's free waterings that come with every ordered sowing. */
export function SowingSeasonCard({
    icon,
    title,
    count,
    unit,
    detail,
    example,
}: {
    icon: ReactNode;
    title: string;
    count: number;
    /** The noun phrase after the number, e.g. "besplatna zalijevanja". */
    unit: string;
    detail: string;
    example: string;
}) {
    return (
        <article className="flex flex-col gap-3 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-7">
            <div className="flex items-center gap-3">
                <span
                    aria-hidden
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted dark:bg-accent [&>svg]:size-7"
                >
                    {icon}
                </span>
                <Typography level="h5" component="h3">
                    {title}
                </Typography>
            </div>
            <p className="m-0 flex items-baseline gap-2.5">
                <strong className="font-[family-name:var(--font-montserrat)] text-5xl font-medium leading-none tabular-nums">
                    {count}
                </strong>
                <span className="font-semibold">{unit}</span>
            </p>
            <Typography level="body1" secondary className="text-pretty">
                {detail}
            </Typography>
            <Typography
                level="body2"
                secondary
                className="mt-auto text-pretty border-t pt-3"
            >
                {example}
            </Typography>
        </article>
    );
}
