'use client';

import { Button } from '@gredice/ui/Button';
import {
    Add,
    Inbox,
    Layers,
    LayoutGrid,
    Send,
    Sprout,
    Success,
    Timer,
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
import {
    settingsSectionHref,
    settingsSections,
} from '../settings/settingsSections';
import { SocialWorkspaceHeader } from '../social-planner/SocialWorkspaceHeader';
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
    const [composing, setComposing] = useState(Boolean(handoff));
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
            <SocialWorkspaceHeader
                active={queue ? 'queue' : 'history'}
                counts={feed.counts}
                accountId={feed.account?.id}
                kind={feed.kind}
                onCompose={() => setComposing(true)}
            />
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @2xl/publishing:flex">
                <PublishingChannel
                    accounts={accounts}
                    account={feed.account}
                    view={feed.view.key}
                    kind={feed.kind}
                />
                <nav
                    aria-label="Vrsta objave"
                    className="col-span-full row-start-2 flex items-center gap-1 rounded-lg border bg-muted/80 p-1 text-xs text-muted-foreground @2xl/publishing:ml-auto"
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
                                'flex flex-1 items-center justify-center min-h-8 gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1.5 @sm/publishing:px-3 font-medium focus-visible:ring-2 focus-visible:ring-ring',
                                feed.kind === key
                                    ? 'bg-background text-foreground shadow-sm ring-1 ring-border [&>svg]:text-brand'
                                    : 'hover:text-foreground',
                            )}
                        >
                            <Icon aria-hidden className="size-3.5 shrink-0" />
                            {label}
                        </Link>
                    ))}
                </nav>
                {queue && !empty && (
                    <ModalConfirm
                        trigger={
                            <Button
                                size="sm"
                                variant="outlined"
                                className="col-start-2 row-start-1 shrink-0 max-md:min-h-10"
                                disabled={processing}
                                loading={processing}
                                startDecorator={
                                    <Send className="size-3.5" aria-hidden />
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
                        Poslat će se do 20 objava iz reda i zakazanih objava
                        kojima je došlo vrijeme slanja, uključujući sve vrste
                        objava i druge kanale.
                    </ModalConfirm>
                )}
            </div>
            {!queue && (
                <nav
                    aria-label="Status objava"
                    className="mt-3 grid grid-cols-2 items-center gap-1 @md/publishing:flex @md/publishing:flex-wrap"
                >
                    {feed.tabs
                        .filter(({ key }) => key !== 'queue')
                        .map(({ key, label, count, href }) => (
                            <Link
                                key={key}
                                href={href}
                                prefetch={false}
                                scroll={false}
                                aria-current={
                                    feed.view.key === key ? 'page' : undefined
                                }
                                className={cx(
                                    'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-2 text-xs @lg/publishing:px-3 font-medium focus-visible:ring-2 focus-visible:ring-ring',
                                    feed.view.key === key
                                        ? 'border-brand bg-brand/10 text-foreground'
                                        : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                                )}
                            >
                                {label}
                                <span
                                    className={cx(
                                        'tabular-nums',
                                        key === 'failed' &&
                                            count &&
                                            'text-red-700 dark:text-red-300',
                                    )}
                                >
                                    {count}
                                </span>
                            </Link>
                        ))}
                </nav>
            )}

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
                    {accounts.length === 0 && (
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
                        setComposing(true);
                    }}
                />
            )}

            {composing && (
                <SocialPublishingComposer
                    accounts={accounts}
                    account={feed.account}
                    handoff={fromPlan}
                    copy={copy}
                    initialFormat={feed.kind === 'all' ? undefined : feed.kind}
                    initialIntent="queue"
                    publishAction={publishAction}
                    onClose={(result) => {
                        setComposing(false);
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
