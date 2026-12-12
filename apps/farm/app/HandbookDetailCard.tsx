import type { Info } from '@gredice/ui/icons';
import type { ReactNode } from 'react';

export function HandbookDetailCard({
    children,
    icon: Icon,
    title,
    heading: Heading = 'h2',
}: {
    children: ReactNode;
    icon: typeof Info;
    title: string;
    heading?: 'h2' | 'h3';
}) {
    return (
        <section className="farm-panel flex items-start gap-3 p-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
                <Heading className="farm-section-title">{title}</Heading>
                {children}
            </div>
        </section>
    );
}
