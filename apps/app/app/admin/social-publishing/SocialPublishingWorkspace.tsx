'use client';

import { Button } from '@gredice/ui/Button';
import {
    Add,
    CalendarDays,
    Globe,
    Inbox,
    Layers,
    LayoutGrid,
    Send,
    Sprout,
    Success,
    Timer,
    Warning,
} from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { cx } from '@gredice/ui/utils';
import { useState, useTransition } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import type {
    changeSocialPostScheduleAction,
    processSocialPublishingQueueAction,
    publishSocialPostAction,
} from '../../(actions)/socialPublishActions';
import type { SubmissionIntent } from '../../(actions)/socialPublishPayload';
import {
    settingsSectionHref,
    settingsSections,
} from '../settings/settingsSections';
import type { planHandoff } from '../social-planner/socialPlannerModel';
import { PublishingChannel } from './PublishingChannel';
import {
    type PublishingAccount,
    type PublishingFeed,
    type PublishingPost,
    publishingHref,
} from './publishingModel';
import { SocialPostTimeline } from './SocialPostTimeline';
import { SocialPublishingComposer } from './SocialPublishingComposer';
import { useSocialPublishing } from './SocialPublishingProvider';

const tabIcons = {
    queue: CalendarDays,
    sent: Send,
    failed: Warning,
    all: Layers,
};

const kinds = [
    { key: 'all', label: 'Sve vrste', icon: Layers },
    { key: 'feed', label: 'Objave', icon: LayoutGrid },
    { key: 'story', label: 'Story', icon: Timer },
] as const;

type WorkspaceProps = {
    accounts: PublishingAccount[];
    feed: PublishingFeed;
    handoff?: ReturnType<typeof planHandoff>;
    invalidPlan?: boolean;
    publishAction: typeof publishSocialPostAction;
    processQueueAction: typeof processSocialPublishingQueueAction;
    changeSchedule: typeof changeSocialPostScheduleAction;
};

export function SocialPublishingWorkspace({
    accounts,
    feed,
    handoff,
    invalidPlan,
    publishAction,
    processQueueAction,
    changeSchedule,
}: WorkspaceProps) {
    const publishing = useSocialPublishing();
    const [composer, setComposer] = useState<SubmissionIntent | null>(
        handoff ? 'queue' : null,
    );
    const [copy, setCopy] = useState<PublishingPost>();
    const [fromPlan, setFromPlan] = useState(handoff);
    const [processing, startProcessing] = useTransition();
    const [notice, setNotice] = useState<{ ok: boolean; message: string }>();
    const queue = feed.view.key === 'queue';
    const empty = !feed.posts.length;
    const EmptyIcon = queue
        ? Inbox
        : feed.view.key === 'failed'
          ? Success
          : Send;

    function processQueue() {
        setNotice(undefined);
        startProcessing(async () => {
            try {
                const result = await processQueueAction(null, new FormData());
                if (result.progress && publishing)
                    publishing.track(result.progress);
                else setNotice(result);
            } catch {
                setNotice({
                    ok: false,
                    message:
                        'Obrada reda nije potvrđena. Osvježi stranicu i provjeri status objava.',
                });
            }
        });
    }

    return (
        <div className="ph-no-capture @container/publishing min-w-0">
            <h1 className="sr-only">Društvene objave</h1>
            <div className="flex flex-col gap-4 pb-4 @2xl/publishing:flex-row @2xl/publishing:items-center @2xl/publishing:justify-between">
                <PublishingChannel
                    accounts={accounts}
                    account={feed.account}
                    view={feed.view.key}
                    kind={feed.kind}
                />
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                        href={KnownPages.SocialPlanner}
                        variant="outlined"
                        className="flex-1 px-3 @2xl/publishing:flex-none"
                        startDecorator={
                            <CalendarDays className="size-4" aria-hidden />
                        }
                    >
                        Planer objava
                    </Button>
                    <Button
                        onClick={() => setComposer('queue')}
                        color="brand"
                        className="flex-1 px-3 @2xl/publishing:flex-none"
                        startDecorator={<Add className="size-4" aria-hidden />}
                    >
                        Nova objava
                    </Button>
                </div>
            </div>

            <div className="flex flex-col-reverse gap-1 border-b @5xl/publishing:flex-row @5xl/publishing:items-center @5xl/publishing:justify-between">
                <nav
                    aria-label="Status objava"
                    className="-mb-px flex min-w-0 items-center justify-between gap-1 overflow-x-auto @md/publishing:justify-start @md/publishing:gap-4"
                >
                    {feed.tabs.map(({ key, label, count, href }) => {
                        const Icon = tabIcons[key];
                        return (
                            <Link
                                key={key}
                                href={href}
                                prefetch={false}
                                scroll={false}
                                aria-current={
                                    feed.view.key === key ? 'page' : undefined
                                }
                                className={cx(
                                    'flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 py-3 text-xs font-medium outline-offset-[-3px] @md/publishing:gap-2 @md/publishing:px-2 @md/publishing:text-sm',
                                    feed.view.key === key
                                        ? 'border-brand text-foreground'
                                        : 'border-transparent text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <Icon
                                    aria-hidden
                                    className="hidden size-4 @lg/publishing:block"
                                />
                                {label}
                                <span
                                    className={cx(
                                        'rounded-full bg-muted px-1.5 text-xs leading-5 tabular-nums',
                                        key === 'failed' &&
                                            count &&
                                            'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
                                    )}
                                >
                                    {count}
                                </span>
                            </Link>
                        );
                    })}
                </nav>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <nav
                        aria-label="Vrsta objave"
                        className="flex w-full items-center gap-0.5 rounded-lg bg-muted p-1 @md/publishing:w-auto"
                    >
                        {kinds.map(({ key, label, icon: Icon }) => (
                            <Link
                                key={key}
                                href={publishingHref(
                                    feed.account?.id,
                                    feed.view.key,
                                    key,
                                )}
                                prefetch={false}
                                scroll={false}
                                aria-current={
                                    feed.kind === key ? 'page' : undefined
                                }
                                className={cx(
                                    'flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium focus-visible:ring-2 focus-visible:ring-ring',
                                    feed.kind === key
                                        ? 'bg-background text-foreground shadow-sm ring-1 ring-border [&>svg]:text-brand'
                                        : 'hover:text-foreground',
                                )}
                            >
                                <Icon aria-hidden className="size-3.5" />
                                {label}
                            </Link>
                        ))}
                    </nav>
                    {!empty && (
                        <div className="flex w-full items-center justify-between gap-3 @md/publishing:w-auto">
                            {queue && (
                                <ModalConfirm
                                    trigger={
                                        <Button
                                            size="sm"
                                            variant="plain"
                                            disabled={processing}
                                            loading={processing}
                                            startDecorator={
                                                <Send
                                                    className="size-3.5"
                                                    aria-hidden
                                                />
                                            }
                                        >
                                            Obradi red
                                        </Button>
                                    }
                                    title="Obradi red"
                                    header="Obradi red za sve kanale?"
                                    confirmLabel="Obradi red"
                                    onConfirm={processQueue}
                                >
                                    Poslat će se do 20 objava iz reda i
                                    zakazanih objava kojima je došlo vrijeme
                                    slanja, uključujući sve vrste objava i druge
                                    kanale.
                                </ModalConfirm>
                            )}
                            <span className="inline-flex items-center gap-1.5">
                                <Globe aria-hidden className="size-3.5" />
                                Zagreb
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {invalidPlan && (
                <p
                    role="alert"
                    className="mt-4 text-sm text-red-700 dark:text-red-300"
                >
                    Plan nije dostupan ili se promijenio. Ponovno ga otvori u
                    planeru.
                </p>
            )}
            {notice && (
                <p
                    role={notice.ok ? 'status' : 'alert'}
                    className={cx(
                        'mx-auto mt-4 max-w-3xl rounded-lg px-4 py-3 text-sm',
                        notice.ok
                            ? 'bg-brand/10 text-brand'
                            : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
                    )}
                >
                    {notice.message}
                </p>
            )}
            {empty ? (
                <div className="flex flex-col items-center px-3 py-16 text-center @2xl/publishing:py-24">
                    <div
                        aria-hidden
                        className="relative mb-5 grid size-16 place-items-center rounded-2xl border bg-card shadow-sm"
                    >
                        <EmptyIcon
                            className="size-8 text-muted-foreground"
                            strokeWidth={1.5}
                        />
                        <span className="absolute -bottom-1.5 -right-1.5 grid size-7 place-items-center rounded-full bg-brand text-brand-foreground ring-4 ring-background">
                            <Sprout className="size-4" />
                        </span>
                    </div>
                    <h2 className="text-lg font-semibold">
                        {feed.kind === 'all'
                            ? feed.view.empty
                            : 'Nema rezultata za odabranu vrstu'}
                    </h2>
                    {queue && (
                        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                            Ovdje ćeš vidjeti zakazane objave i one koje čekaju
                            slanje.
                        </p>
                    )}
                    {accounts.length === 0 ? (
                        <Button
                            href={settingsSectionHref(
                                settingsSections.integrations,
                            )}
                            variant="outlined"
                            className="mt-5"
                            startDecorator={
                                <Add aria-hidden className="size-4" />
                            }
                        >
                            Poveži račun
                        </Button>
                    ) : (
                        queue && (
                            <Button
                                onClick={() => setComposer('schedule')}
                                variant="outlined"
                                className="mt-5"
                                startDecorator={
                                    <CalendarDays
                                        aria-hidden
                                        className="size-4"
                                    />
                                }
                            >
                                Zakaži objavu
                            </Button>
                        )
                    )}
                </div>
            ) : (
                <SocialPostTimeline
                    changeSchedule={async (change) => {
                        setNotice(undefined);
                        const result = await changeSchedule(change);
                        if (result.ok) setNotice(result);
                        return result;
                    }}
                    feed={feed}
                    accounts={accounts}
                    onCopy={(post) => {
                        setCopy(post);
                        setComposer('queue');
                    }}
                />
            )}

            {composer && (
                <SocialPublishingComposer
                    accounts={accounts}
                    account={feed.account}
                    handoff={fromPlan}
                    copy={copy}
                    initialFormat={feed.kind === 'all' ? undefined : feed.kind}
                    initialIntent={composer}
                    publishAction={publishAction}
                    onClose={(result) => {
                        setComposer(null);
                        setFromPlan(null);
                        setCopy(undefined);
                        if (
                            result &&
                            fromPlan &&
                            window.location.pathname ===
                                KnownPages.SocialPublishing
                        ) {
                            const url = new URL(window.location.href);
                            for (const key of ['plan', 'channel', 'version'])
                                url.searchParams.delete(key);
                            window.history.replaceState(null, '', url);
                        }
                        if (result)
                            setNotice(
                                result.progress && publishing
                                    ? undefined
                                    : result,
                            );
                    }}
                />
            )}
        </div>
    );
}
