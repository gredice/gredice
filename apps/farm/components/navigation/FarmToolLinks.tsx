import {
    Book,
    CloudUpload,
    Navigate,
    Printer,
    Settings,
    Sprout,
    Wallet,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';

const tools = [
    {
        href: '/sync',
        destination: 'sync',
        icon: CloudUpload,
        label: 'Slanje i potvrde',
    },
    {
        href: '/schedule?print=1',
        destination: 'schedule',
        icon: Printer,
        label: 'Etikete',
    },
    {
        href: '/payouts',
        destination: 'payouts',
        icon: Wallet,
        label: 'Isplate',
    },
    {
        href: '/operations',
        destination: 'operations',
        icon: Book,
        label: 'Priručnik radnji',
    },
    { href: '/plants', destination: 'plants', icon: Sprout, label: 'Biljke' },
    {
        href: '/settings',
        destination: 'settings',
        icon: Settings,
        label: 'Postavke',
    },
] as const;

export function FarmToolLinks({ pathname }: { pathname?: string }) {
    const sidebar = pathname !== undefined;
    return (
        <nav
            aria-label="Dodatne mogućnosti"
            className={sidebar ? 'space-y-1 border-t pt-4' : 'farm-list'}
        >
            {tools.map(({ href, destination, icon: Icon, label }) => {
                const selected =
                    pathname === href || pathname?.startsWith(`${href}/`);
                return (
                    <Link
                        key={href}
                        href={href}
                        aria-current={selected ? 'page' : undefined}
                        data-farm-analytics="navigation"
                        data-farm-navigation-destination={destination}
                        data-farm-navigation-source={
                            sidebar ? 'desktop_sidebar' : 'more_page'
                        }
                        className={cx(
                            'flex min-h-11 items-center gap-3 px-3 text-[0.875rem] font-semibold hover:bg-muted focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring',
                            sidebar
                                ? 'rounded-xl text-muted-foreground'
                                : 'py-3',
                            selected && 'bg-primary/10 text-primary',
                        )}
                    >
                        <span
                            className={
                                sidebar
                                    ? ''
                                    : 'grid size-9 place-items-center rounded-xl bg-primary/10 text-primary'
                            }
                        >
                            <Icon aria-hidden className="size-[1.125rem]" />
                        </span>
                        <span className="flex-1">{label}</span>
                        {!sidebar && (
                            <Navigate
                                aria-hidden
                                className="size-4 text-muted-foreground"
                            />
                        )}
                    </Link>
                );
            })}
        </nav>
    );
}
