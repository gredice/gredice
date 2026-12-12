import type { ReactNode } from 'react';
import { Button } from '../Button';
import { GameToolsIcon } from '../GameIcons';
import { ArrowUpRight, LayoutGrid, ToggleLeft } from '../icons';
import { Link } from '../Link';

const pages = [
    { id: 'overview', href: '/debug', title: 'Pregled', icon: LayoutGrid },
    {
        id: 'flags',
        href: '/debug/flags',
        title: 'Zastavice značajki',
        icon: ToggleLeft,
    },
] as const;

export function DebugPage({
    appName,
    activePage,
    homePath = '/',
    children,
}: {
    appName: string;
    /** Only apps with both routes show the page switcher. */
    activePage?: 'overview' | 'flags';
    homePath?: string;
    children: ReactNode;
}) {
    // Public sites already provide the main landmark around their content.
    const Container = activePage ? 'main' : 'div';
    return (
        <Container
            className={
                activePage
                    ? 'min-h-dvh w-full bg-muted text-foreground dark:bg-background'
                    : 'my-6 overflow-hidden rounded-2xl border bg-muted text-foreground dark:bg-background'
            }
        >
            <header className="border-b bg-card">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-2 px-4 sm:px-6 md:justify-start md:gap-x-10">
                    <div className="flex h-16 items-center gap-2">
                        <GameToolsIcon
                            aria-hidden
                            className="size-7 min-[360px]:size-9"
                        />
                        <span className="text-lg min-[360px]:text-xl font-bold tracking-tight">
                            Debug
                        </span>
                        <span aria-hidden className="text-foreground/30">
                            /
                        </span>
                        <span className="text-sm font-medium text-foreground/70">
                            {appName}
                        </span>
                    </div>
                    {activePage && (
                        <nav
                            aria-label="Debug"
                            className="order-last flex w-full gap-6 md:order-none md:w-auto"
                        >
                            {pages.map(({ id, title, href, icon: Icon }) => (
                                <Link
                                    key={id}
                                    href={href}
                                    aria-current={
                                        activePage === id ? 'page' : undefined
                                    }
                                    className="flex h-11 items-center gap-2 border-b-2 border-transparent text-sm font-semibold text-foreground/70 transition-colors hover:text-brand focus-visible:outline-brand aria-[current=page]:border-brand aria-[current=page]:text-brand md:h-16"
                                >
                                    <Icon aria-hidden className="size-4" />
                                    {title}
                                </Link>
                            ))}
                        </nav>
                    )}
                    <Button
                        href={homePath}
                        navigation="document"
                        variant="outlined"
                        className="ml-auto h-9 gap-1.5 rounded-lg border-border bg-card px-2.5 text-xs sm:px-3 sm:text-sm"
                        endDecorator={
                            <ArrowUpRight
                                aria-hidden
                                className="hidden size-4 min-[360px]:block"
                            />
                        }
                    >
                        Otvori aplikaciju
                    </Button>
                </div>
            </header>
            <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-9">
                {children}
            </div>
        </Container>
    );
}
