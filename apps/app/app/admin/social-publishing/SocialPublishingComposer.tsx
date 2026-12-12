import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Check, Edit, Eye, Layers, Link, Warning } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { cx } from '@gredice/ui/utils';
import { type FormEvent, useState, useTransition } from 'react';
import type {
    PublishSocialPostState,
    publishSocialPostAction,
} from '../../(actions)/socialPublishActions';
import type { SubmissionIntent } from '../../(actions)/socialPublishPayload';
import type { planHandoff } from '../social-planner/socialPlannerModel';
import { ComposerChannelFields } from './ComposerChannelFields';
import { ComposerChannels } from './ComposerChannels';
import { ComposerDelivery } from './ComposerDelivery';
import {
    type ChannelDraft,
    copiedMedia,
    futureSchedule,
    initialChannels,
    mediaLines,
    resolveChannel,
} from './composerModel';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import type { PublishingAccount, PublishingPost } from './publishingModel';
import { SocialMediaUploadField } from './SocialMediaUploadField';
import { SocialPostPreview } from './SocialPostPreview';

type ComposerProps = {
    accounts: PublishingAccount[];
    account?: PublishingAccount;
    handoff?: ReturnType<typeof planHandoff>;
    copy?: PublishingPost;
    initialIntent: SubmissionIntent;
    publishAction: typeof publishSocialPostAction;
    onClose: (result?: PublishSocialPostState) => void;
};

export function SocialPublishingComposer({
    accounts,
    account,
    handoff,
    copy,
    initialIntent,
    publishAction,
    onClose,
}: ComposerProps) {
    const active = accounts.filter((item) => item.status === 'active');
    const [drafts, setDrafts] = useState(() =>
        initialChannels(active, account, handoff, copy),
    );
    const [selectedId, setSelectedId] = useState<string | undefined>(
        drafts[0]?.id,
    );
    const [preview, setPreview] = useState(false);
    const [body, setBody] = useState(handoff?.caption ?? copy?.body ?? '');
    const [mediaText, setMediaText] = useState(() => copiedMedia(copy));
    const [title, setTitle] = useState(copy?.title ?? '');
    const [url, setUrl] = useState(copy?.url ?? '');
    const [intent, setIntent] = useState(initialIntent);
    const [uploading, setUploading] = useState(false);
    const [pending, startPublishing] = useTransition();
    const [error, setError] = useState('');
    const [results, setResults] = useState<
        { id: string; label: string; ok: boolean; message: string }[]
    >([]);
    const [blocked, setBlocked] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [discard, setDiscard] = useState(false);
    const [token, setToken] = useState(() => crypto.randomUUID());
    // Keep the same modal implementation during rotation so uploads and local time survive.
    const [useDrawer] = useState(
        () =>
            typeof window !== 'undefined' &&
            window.matchMedia('(max-width: 767px)').matches,
    );
    const busy = pending || uploading;
    const media = mediaLines(mediaText);
    const channels = drafts.map((draft) => resolveChannel(draft, media, url));
    const current =
        channels.find(({ channel }) => channel.id === selectedId) ??
        channels[0];
    const channel = current?.channel;
    const selected = active.find((item) => item.id === channel?.accountId);
    const customized = channel?.body !== undefined;
    const caption = channel?.body ?? body;
    const needsTitle = channels.some(
        ({ definition }) => definition?.requiresTitle,
    );
    const needsLink = channels.some(({ target }) => target.postType === 'link');

    function close() {
        if (busy) return;
        if (dirty) setDiscard(true);
        else onClose();
    }

    function updateChannel(patch: Partial<ChannelDraft>) {
        setDrafts((items) =>
            items.map((item) =>
                item.id === channel.id ? { ...item, ...patch } : item,
            ),
        );
        setDirty(true);
        setError('');
    }

    function showIssue(message: string, id?: string) {
        const problem = channels.find(({ channel }) => channel.id === id);
        if (problem) setSelectedId(problem.channel.id);
        setError(problem ? `${problem.label} · ${message}` : message);
        setPreview(false);
    }

    function handleResult(result: PublishSocialPostState) {
        if (result.ok) {
            onClose(result);
            return;
        }
        showIssue(result.message, result.targetId);
        if (result.uncertain || result.errorCode === 'duplicate_submission')
            setBlocked(true);
        if (result.results?.length) {
            const retryable = new Set(
                result.results
                    .filter((item) => !item.ok && !item.uncertain)
                    .map((item) => item.id),
            );
            setResults(
                result.results.length === 1
                    ? []
                    : result.results.map((item) => {
                          const match = channels.find(
                              ({ channel }) => channel.id === item.id,
                          );
                          return {
                              ...item,
                              label: match
                                  ? `${match.label} · ${match.channel.destination}`
                                  : '',
                          };
                      }),
            );
            const remaining = drafts.filter(({ id }) => retryable.has(id));
            if (remaining.length) {
                setDrafts(remaining);
                setSelectedId(remaining[0].id);
            } else setBlocked(true);
        }
        setToken(crypto.randomUUID());
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || blocked || !channels.length) return;
        const problem = channels.find(({ issue }) => issue);
        if (problem?.issue) return showIssue(problem.issue, problem.channel.id);
        if (needsTitle && !title.trim())
            return showIssue('Unesi naslov za Reddit.');
        if (needsLink && !url.trim())
            return showIssue('Unesi poveznicu za objavu.');
        const data = new FormData();
        data.set('intent', intent);
        data.set('submissionToken', token);
        data.set('body', body);
        data.set('mediaUrls', mediaText);
        data.set('title', title);
        data.set('url', url);
        data.set(
            'targets',
            JSON.stringify(channels.map(({ target }) => target)),
        );
        if (intent === 'schedule') {
            const scheduled = futureSchedule(
                String(new FormData(event.currentTarget).get('scheduledAt')),
            );
            if (!scheduled) return showIssue('Odaberi vrijeme u budućnosti.');
            data.set('scheduledAt', scheduled);
        }
        setError('');
        startPublishing(async () => {
            try {
                handleResult(await publishAction(null, data));
            } catch {
                setBlocked(true);
                setError(
                    'Slanje nije potvrđeno. Provjeri status objava prije ponovnog pokušaja.',
                );
            }
        });
    }

    return (
        <Modal
            title="Nova objava"
            open
            onOpenChange={(open) => {
                if (!open) close();
            }}
            dismissible={!busy}
            disableMobile
            mobileOverride={useDrawer}
            className="ph-no-capture mx-auto max-w-[62rem] gap-0 overflow-hidden p-0 [&_[data-modal-scroll-content]]:p-0"
        >
            <form
                noValidate
                onSubmit={submit}
                onChange={() => {
                    setDirty(true);
                    setError('');
                }}
                onKeyDown={(event) => {
                    // Enter in an account or URL field must never publish.
                    if (
                        event.key === 'Enter' &&
                        event.target instanceof HTMLInputElement &&
                        ['text', 'url'].includes(event.target.type)
                    )
                        event.preventDefault();
                }}
                className="flex max-h-[calc(100dvh-3rem)] min-w-0 flex-col"
            >
                <header className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-6 sm:py-4">
                    <h2 className="text-lg font-semibold">Nova objava</h2>
                    <Button
                        type="button"
                        className="mr-7 min-[900px]:hidden"
                        size="sm"
                        variant="outlined"
                        disabled={!channel}
                        aria-pressed={preview}
                        startDecorator={
                            preview ? (
                                <Edit className="size-4" aria-hidden />
                            ) : (
                                <Eye className="size-4" aria-hidden />
                            )
                        }
                        onClick={() => setPreview(!preview)}
                    >
                        {preview ? 'Uredi' : 'Pregled'}
                    </Button>
                </header>
                <div className="grid min-h-0 flex-1 overflow-y-auto overscroll-contain min-[900px]:grid-cols-[1.4fr_1fr]">
                    <div className="min-w-0 space-y-4 p-4 sm:p-6">
                        {handoff && (
                            <p
                                className={cx(
                                    'rounded-md bg-muted p-3 text-xs',
                                    preview && 'hidden min-[900px]:block',
                                )}
                            >
                                Tekst iz planera. Provjeri odredišta i dodaj
                                javne medije. Status plana ažurira se ručno.
                            </p>
                        )}
                        {copy && (
                            <p
                                className={cx(
                                    'text-xs text-muted-foreground',
                                    preview && 'hidden min-[900px]:block',
                                )}
                            >
                                Kopija objave · Provjeri odredišta i odaberi
                                novi termin slanja.
                            </p>
                        )}
                        <ComposerChannels
                            accounts={active}
                            channels={channels}
                            selectedId={channel?.id}
                            disabled={busy || blocked}
                            onSelect={setSelectedId}
                            onChange={(items, id) => {
                                setDrafts(items);
                                setSelectedId(id);
                                setDirty(true);
                                setError('');
                                setPreview(false);
                            }}
                        />
                        <fieldset
                            disabled={pending || blocked}
                            className={cx(
                                'min-w-0 space-y-4',
                                preview && 'hidden min-[900px]:block',
                            )}
                        >
                            <div className="space-y-2">
                                {(channels.length > 1 || customized) && (
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                        <span className="flex items-center gap-1.5 text-xs font-medium">
                                            {customized ? (
                                                <PublishingProviderIcon
                                                    provider={channel.provider}
                                                    className="size-4"
                                                />
                                            ) : (
                                                <Layers
                                                    aria-hidden
                                                    className="size-4"
                                                />
                                            )}
                                            {customized
                                                ? `Tekst za ${current.label}`
                                                : 'Zajednički tekst'}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="plain"
                                            size="xs"
                                            className="text-brand"
                                            disabled={busy}
                                            startDecorator={
                                                <Edit
                                                    aria-hidden
                                                    className="size-3.5"
                                                />
                                            }
                                            onClick={() =>
                                                updateChannel({
                                                    body: customized
                                                        ? undefined
                                                        : body,
                                                })
                                            }
                                        >
                                            {customized
                                                ? 'Vrati zajednički tekst'
                                                : `Prilagodi za ${current.label}`}
                                        </Button>
                                    </div>
                                )}
                                <div className="overflow-hidden rounded-xl border bg-card focus-within:border-brand">
                                    <textarea
                                        aria-label="Sadržaj objave"
                                        value={caption}
                                        onChange={(event) => {
                                            if (customized)
                                                updateChannel({
                                                    body: event.target.value,
                                                });
                                            else setBody(event.target.value);
                                        }}
                                        rows={5}
                                        maxLength={40000}
                                        placeholder="Što želiš podijeliti?"
                                        className="block w-full resize-y bg-transparent p-4 text-sm outline-none placeholder:text-muted-foreground"
                                    />
                                    <div className="flex items-center justify-between gap-2 px-4 pb-2 text-xs text-muted-foreground">
                                        <span>
                                            {channels.length > 1 &&
                                                'Zajednički mediji'}
                                        </span>
                                        <span className="tabular-nums">
                                            {Array.from(caption).length} znakova
                                        </span>
                                    </div>
                                    <div hidden={!channel}>
                                        <SocialMediaUploadField
                                            provider={channel?.provider ?? ''}
                                            providerAccountKey={
                                                channel?.providerAccountKey ??
                                                ''
                                            }
                                            isUploading={uploading}
                                            onUploadingChange={setUploading}
                                            mediaUrlsText={mediaText}
                                            setMediaUrlsText={setMediaText}
                                        />
                                    </div>
                                </div>
                            </div>
                            {current && (
                                <ComposerChannelFields
                                    current={current}
                                    accounts={active}
                                    media={media}
                                    disabled={busy || blocked}
                                    onChange={updateChannel}
                                />
                            )}
                            <details
                                open={
                                    needsTitle ||
                                    needsLink ||
                                    !!copy?.title ||
                                    !!copy?.url
                                }
                            >
                                <summary className="cursor-pointer text-sm font-medium">
                                    <Link
                                        aria-hidden
                                        className="mr-1 inline size-4"
                                    />
                                    Naslov i poveznica
                                </summary>
                                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                    <Input
                                        label="Naslov"
                                        maxLength={300}
                                        required={needsTitle}
                                        value={title}
                                        onChange={(event) =>
                                            setTitle(event.target.value)
                                        }
                                        fullWidth
                                    />
                                    <Input
                                        label="URL"
                                        type="url"
                                        required={needsLink}
                                        placeholder="https://gredice.com"
                                        value={url}
                                        onChange={(event) =>
                                            setUrl(event.target.value)
                                        }
                                        fullWidth
                                    />
                                </div>
                            </details>
                        </fieldset>
                    </div>
                    <aside
                        className={cx(
                            'min-w-0 space-y-4 bg-muted/50 p-4 sm:p-6 min-[900px]:block min-[900px]:min-h-[min(60dvh,33.5rem)] min-[900px]:border-l',
                            !preview && 'hidden',
                        )}
                    >
                        <h3 className="hidden items-center gap-2 text-sm font-semibold min-[900px]:flex">
                            <Eye aria-hidden className="size-4" /> Pregled
                        </h3>
                        {current ? (
                            <SocialPostPreview
                                key={channel.id}
                                provider={channel.provider}
                                label={selected?.label ?? current.label}
                                handle={selected?.handle || channel.destination}
                                destination={channel.destination}
                                postType={current.target.postType}
                                title={title.trim()}
                                body={caption.trim()}
                                url={url.trim()}
                                mediaUrls={current.attachments}
                            />
                        ) : (
                            <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
                                <Layers
                                    className="size-9"
                                    strokeWidth={1.5}
                                    aria-hidden
                                />
                                Odaberi kanale za pregled objave.
                            </div>
                        )}
                    </aside>
                    {results.length > 0 && (
                        <ul className="space-y-2 border-t p-4 text-sm min-[900px]:col-span-2">
                            {results.map((item) => (
                                <li
                                    key={item.id}
                                    className="flex items-center gap-2"
                                >
                                    {item.ok ? (
                                        <Check
                                            className="size-4 shrink-0 text-brand"
                                            aria-hidden
                                        />
                                    ) : (
                                        <Warning
                                            className="size-4 shrink-0 text-amber-600"
                                            aria-hidden
                                        />
                                    )}
                                    <span>
                                        {item.label} · {item.message}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                {error && (
                    <p
                        role="alert"
                        className="border-t bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200 sm:px-6"
                    >
                        {error}
                    </p>
                )}
                <ComposerDelivery
                    intent={intent}
                    onIntentChange={setIntent}
                    count={channels.length}
                    pending={pending}
                    busy={busy}
                    blocked={blocked}
                    onClose={close}
                />
            </form>
            {discard && (
                <ModalConfirm
                    open
                    title="Potvrda"
                    header="Odbaciti nespremljenu objavu?"
                    confirmLabel="Odbaci"
                    onOpenChange={setDiscard}
                    onConfirm={() => onClose()}
                />
            )}
        </Modal>
    );
}
