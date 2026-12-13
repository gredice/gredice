import { Button } from '@gredice/ui/Button';
import { ArrowLeft } from '@gredice/ui/icons';
import type { ReactNode } from 'react';

export function DebugScenePage({
    title,
    actions,
    back = { href: '/debug', label: 'Debug' },
    children,
    ...props
}: {
    title: string;
    back?: { href: string; label: string };
    actions: ReactNode;
    children: ReactNode;
}) {
    return (
        <main
            className="flex h-dvh w-full flex-col overflow-hidden bg-game-sky"
            {...props}
        >
            <header className="flex shrink-0 items-center justify-between gap-2 border-b bg-card px-2 py-2 text-foreground sm:px-5 sm:py-3">
                <div className="flex min-w-0 items-center gap-2 sm:gap-4">
                    <Button
                        href={back.href}
                        variant="plain"
                        color="brand"
                        title={back.label}
                        className="h-9 shrink-0 px-1 max-sm:w-9"
                        startDecorator={
                            <ArrowLeft aria-hidden className="size-4" />
                        }
                    >
                        <span className="max-sm:sr-only">{back.label}</span>
                    </Button>
                    <span
                        aria-hidden
                        className="hidden text-foreground/30 sm:block"
                    >
                        /
                    </span>
                    <h1
                        className="truncate font-semibold sm:text-lg"
                        title={title}
                    >
                        {title}
                    </h1>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {actions}
                </div>
            </header>
            <div data-game-viewport="" className="relative min-h-0 flex-1">
                {children}
            </div>
        </main>
    );
}
