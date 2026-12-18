import { Button } from '@gredice/ui/Button';
import { Add, CalendarDays, History, Inbox, Warning } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import { KnownPages } from '../../../src/KnownPages';
import {
    type PublishingFeed,
    publishingHref,
    type WorkspaceCounts,
} from '../social-publishing/publishingModel';

type HeaderProps = {
    active: 'calendar' | 'queue' | 'history';
    counts: WorkspaceCounts;
    accountId?: number;
    kind?: PublishingFeed['kind'];
    onCompose: () => void;
    disabled?: boolean;
};

export function SocialWorkspaceHeader({
    active,
    counts,
    accountId,
    kind = 'all',
    onCompose,
    disabled,
}: HeaderProps) {
    const tabs = [
        {
            key: 'calendar',
            label: 'Kalendar',
            icon: CalendarDays,
            href: KnownPages.SocialPlanner,
        },
        {
            key: 'queue',
            label: 'Red objava',
            count: counts.queue,
            icon: Inbox,
            href: publishingHref(accountId, 'queue', kind),
        },
        {
            key: 'history',
            label: 'Povijest',
            count: counts.failed || undefined,
            icon: History,
            href: publishingHref(accountId, 'history', kind),
        },
    ];
    return (
        <header className="@container/social">
            <h1 className="sr-only">Planer objava</h1>
            <div className="flex flex-col-reverse gap-1 border-b @xl/social:flex-row @xl/social:items-center @xl/social:justify-between">
                <nav
                    aria-label="Planer objava"
                    className="-mb-px flex items-center justify-between gap-1 @xl/social:gap-4"
                >
                    {tabs.map(({ key, label, icon: Icon, href, count }) => (
                        <Link
                            key={key}
                            href={href}
                            prefetch={false}
                            aria-current={active === key ? 'page' : undefined}
                            className={cx(
                                'flex min-h-12 items-center justify-center gap-1 whitespace-nowrap border-b-2 text-xs font-medium outline-offset-[-3px] @xs/social:text-sm @sm/social:gap-2 @sm/social:px-1 @xl/social:px-2',
                                active === key
                                    ? 'border-brand text-foreground [&>svg]:text-brand'
                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <Icon
                                aria-hidden
                                className="hidden size-4 @md/social:block"
                            />
                            {label}
                            {count !== undefined && (
                                <span
                                    title={
                                        key === 'history'
                                            ? `Neuspjelo · ${count}`
                                            : String(count)
                                    }
                                    className={cx(
                                        'inline-flex items-center gap-1 rounded-full px-1.5 text-xs leading-5 tabular-nums',
                                        key === 'history'
                                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
                                            : 'bg-muted',
                                    )}
                                >
                                    {key === 'history' && (
                                        <Warning
                                            className="size-3"
                                            aria-hidden
                                        />
                                    )}
                                    <span className="sr-only">
                                        {key === 'history' && 'Neuspjelo '}
                                        {count}
                                    </span>
                                    <span aria-hidden>
                                        {count > 99 ? '99+' : count}
                                    </span>
                                </span>
                            )}
                        </Link>
                    ))}
                </nav>
                <Button
                    onClick={onCompose}
                    disabled={disabled}
                    color="brand"
                    size="sm"
                    className="shrink-0 px-3 max-md:min-h-11 @xl/social:mb-1"
                    startDecorator={<Add className="size-4" aria-hidden />}
                >
                    Nova objava
                </Button>
            </div>
        </header>
    );
}
