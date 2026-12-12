import type { ReactNode } from 'react';

export function SetupStepTitle({
    step,
    children,
    level = 3,
}: {
    step: number;
    children: ReactNode;
    level?: 3 | 4;
}) {
    const Heading = level === 3 ? 'h3' : 'h4';
    return (
        <Heading className="flex items-center gap-2.5 text-base font-semibold">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
                {step}
            </span>
            {children}
        </Heading>
    );
}
