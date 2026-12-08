import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

/**
 * One step of a numbered timeline on a public content page: a rail with the
 * step number and a dashed connector (as the landing steps on phones) beside
 * a card with the copy on one side and the step's media on the other from
 * `lg`. Render the steps as children of an `ol`.
 */
export function TimelineStep({
    id,
    step,
    actor,
    actorIcon,
    highlighted,
    earth,
    title,
    media,
    showConnector,
    children,
}: {
    /** Anchor for links to this step. */
    id?: string;
    step: number;
    actor: string;
    actorIcon: ReactNode;
    /** Brand-coloured actor chip, used for the work done by the OPG team. */
    highlighted?: boolean;
    /** Dark earth-brown card in both site themes; at most one per page. */
    earth?: boolean;
    title: string;
    media: ReactNode;
    showConnector?: boolean;
    children: ReactNode;
}) {
    return (
        <li id={id} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4">
            <div aria-hidden className="flex flex-col items-center">
                <span className="landing-step-number">{step}</span>
                {showConnector ? (
                    <span className="mt-2 w-0 flex-1 border-l-2 border-dashed border-muted-foreground/30" />
                ) : null}
            </div>
            <div className={cx('min-w-0', showConnector && 'pb-8')}>
                <div
                    className={cx(
                        'grid items-center gap-6 rounded-2xl border border-b-4 p-5 sm:p-7 lg:grid-cols-2 lg:gap-10',
                        earth ? 'earth-card' : 'border-tertiary bg-card',
                    )}
                >
                    <div className="flex min-w-0 flex-col items-start gap-3">
                        <span
                            className="landing-step-actor"
                            data-highlighted={highlighted || undefined}
                        >
                            {actorIcon}
                            <span className="sr-only">{`${step.toString()}. korak, `}</span>
                            {actor}
                        </span>
                        <Typography
                            level="h4"
                            component="h3"
                            className="text-xl lg:text-2xl"
                        >
                            {title}
                        </Typography>
                        {children}
                    </div>
                    <div className="min-w-0">{media}</div>
                </div>
            </div>
        </li>
    );
}
