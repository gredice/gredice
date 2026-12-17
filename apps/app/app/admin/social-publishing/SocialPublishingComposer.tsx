import { Button } from '@gredice/ui/Button';
import { Checkbox } from '@gredice/ui/Checkbox';
import { Input } from '@gredice/ui/Input';
import { Check, Edit, Eye, Layers, Link, Warning } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { SelectItems } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import { type FormEvent, useRef, useState, useTransition } from 'react';
import {
    type PostPlacement,
    type PublishingFormat,
    publishingFormatLabels,
} from '../../../src/social/publishingFormats';
import type {
    PublishSocialPostState,
    publishSocialPostAction,
} from '../../(actions)/socialPublishActions';
import type { SubmissionIntent } from '../../(actions)/socialPublishPayload';
import type { planHandoff } from '../social-planner/socialPlannerModel';
import { ComposerCaption } from './ComposerCaption';
import { ComposerChannelFields } from './ComposerChannelFields';
import { ComposerChannels } from './ComposerChannels';
import { ComposerDelivery } from './ComposerDelivery';
import { ComposerFrame } from './ComposerFrame';
import { ComposerPlacementTabs } from './ComposerPlacementTabs';
import {
    type ChannelDraft,
    copiedMedia,
    futureSchedule,
    initialChannels,
    manualChannel,
    mediaLines,
} from './composerModel';
import { composerPlacements, storyDestination } from './composerPlacements';
import {
    PublishingFormatPicker,
    publishingFormatOptions,
} from './PublishingFormatPicker';
import type { PublishingAccount, PublishingPost } from './publishingModel';
import { prepareSocialTargets } from './renderSocialMedia';
import { SocialMediaUploadField } from './SocialMediaUploadField';
import { SocialPostPreview } from './SocialPostPreview';
import { useSocialPublishing } from './SocialPublishingProvider';
import { type SocialFrame, storyTextLimit } from './socialFrame';

type ComposerProps = {
    accounts: PublishingAccount[];
    account?: PublishingAccount;
    handoff?: ReturnType<typeof planHandoff>;
    copy?: PublishingPost;
    initialIntent: SubmissionIntent;
    initialFormat?: PublishingFormat;
    initialScheduledAt?: string;
    publishAction: typeof publishSocialPostAction;
    onClose: (result?: PublishSocialPostState, scheduledAt?: string) => void;
};

export function SocialPublishingComposer({
    accounts,
    account,
    handoff,
    copy,
    initialIntent,
    initialFormat,
    initialScheduledAt,
    publishAction,
    onClose,
}: ComposerProps) {
    const active = accounts.filter((item) => item.status === 'active');
    const [format, setFormat] = useState<PublishingFormat>(
        copy
            ? copy.postType === 'story'
                ? 'story'
                : 'feed'
            : handoff
              ? (handoff.format ?? 'feed')
              : (initialFormat ?? 'feed'),
    );
    const [drafts, setDrafts] = useState(() =>
        !active.length && !copy && !handoff && !account && format === 'story'
            ? [manualChannel('instagram')]
            : initialChannels(active, account, handoff, copy),
    );
    const [selectedId, setSelectedId] = useState<string | undefined>(
        drafts[0]?.id,
    );
    const [editing, setEditing] = useState<PostPlacement>(
        format === 'story' ? 'story' : 'feed',
    );
    const [preview, setPreview] = useState(false);
    const [body, setBody] = useState(
        format === 'story' ? '' : (handoff?.caption ?? copy?.body ?? ''),
    );
    // A copy already contains any Story lettering in its exported media.
    const [storyBody, setStoryBody] = useState(
        format === 'story' ? (handoff?.caption ?? '') : '',
    );
    const [mediaText, setMediaText] = useState(() => copiedMedia(copy));
    const [storyMediaText, setStoryMediaText] = useState('');
    const [shareMedia, setShareMedia] = useState(true);
    const [frames, setFrames] = useState<
        Partial<Record<PostPlacement, SocialFrame>>
    >({});
    const [retryIds, setRetryIds] = useState<Set<string>>();
    const files = useRef(new Map<string, File>());
    const [processing, setProcessing] = useState(false);
    const [title, setTitle] = useState(copy?.title ?? '');
    const [url, setUrl] = useState(copy?.url ?? '');
    const [intent, setIntent] = useState(initialIntent);
    const [uploading, setUploading] = useState(false);
    const publishing = useSocialPublishing();
    const submitting = useRef(false);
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
    const storyMedia = shareMedia ? media : mediaLines(storyMediaText);
    const { channels, placements } = composerPlacements(
        drafts,
        format,
        media,
        url,
        storyMedia,
        storyBody,
        retryIds,
    );
    const feeds = placements.filter((item) => item.placement === 'feed');
    const stories = placements.filter((item) => item.placement === 'story');
    const selectedChannel =
        channels.find(({ channel }) => channel.id === selectedId) ??
        channels[0];
    const channel = selectedChannel?.channel;
    const choices = placements.filter(
        (item) => item.channel.id === channel?.id,
    );
    const current =
        choices.find((item) => item.placement === editing) ?? choices[0];
    const placement =
        current?.placement ?? (format === 'story' ? 'story' : 'feed');
    const story = placement === 'story';
    const selected = active.find((item) => item.id === channel?.accountId);
    const custom = story ? channel?.story?.body : channel?.body;
    const shared = story ? storyBody : body;
    const needsTitle = feeds.some(
        ({ definition }) => definition?.requiresTitle,
    );
    const needsLink = feeds.some(({ target }) => target.postType === 'link');
    const disabled = busy || blocked;
    const separate = story && !shareMedia;

    function changeSharing(checked: boolean | 'indeterminate') {
        setShareMedia(checked === true);
        setDirty(true);
        setError('');
    }

    function customize(value?: string) {
        updateChannel(
            story
                ? { story: { ...channel.story, body: value } }
                : { body: value },
        );
    }

    function updateFields(patch: Partial<ChannelDraft>) {
        if (story && patch.mediaUrl !== undefined)
            updateChannel({
                story: { ...channel.story, mediaUrl: patch.mediaUrl },
            });
        else updateChannel(patch);
    }

    function selectFormat(value: PublishingFormat) {
        setFormat(value);
        setEditing(value === 'story' ? 'story' : 'feed');
        if (value === 'story' && channel && !storyDestination(channel)) {
            const first = drafts.find(storyDestination);
            if (first) setSelectedId(first.id);
            else if (
                drafts.length === 1 &&
                !channel.accountId &&
                !channel.destination &&
                channel.provider === 'reddit'
            )
                updateChannel({
                    ...manualChannel('instagram'),
                    id: channel.id,
                });
        }
        setDirty(true);
        setError('');
    }

    function editPlacement(value: PostPlacement) {
        const matches = value === 'story' ? stories : feeds;
        if (!matches.some((item) => item.channel.id === selectedId))
            setSelectedId(matches[0]?.channel.id);
        setEditing(value);
    }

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
        const problem = placements.find(({ target }) => target.id === id);
        if (problem) {
            setSelectedId(problem.channel.id);
            setEditing(problem.placement);
        }
        setError(
            problem
                ? [
                      problem.label,
                      publishingFormatLabels[problem.placement],
                      message,
                  ].join(' · ')
                : message,
        );
        setPreview(false);
    }

    function handleResult(
        result: PublishSocialPostState,
        scheduledAt?: string,
    ) {
        if (result.progress) publishing?.track(result.progress);
        if (result.ok) {
            onClose(result, scheduledAt);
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
                          const match = placements.find(
                              ({ target }) => target.id === item.id,
                          );
                          return {
                              ...item,
                              label: match
                                  ? [
                                        match.label,
                                        match.channel.destination,
                                        format === 'feed'
                                            ? ''
                                            : publishingFormatLabels[
                                                  match.placement
                                              ],
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')
                                  : '',
                          };
                      }),
            );
            const remaining = placements.filter(({ target }) =>
                retryable.has(target.id),
            );
            if (remaining.length) {
                setDrafts(
                    drafts.filter((draft) =>
                        remaining.some((item) => item.channel.id === draft.id),
                    ),
                );
                setSelectedId(remaining[0].channel.id);
                setEditing(remaining[0].placement);
                if (retryable.size !== placements.length || retryIds)
                    setRetryIds(retryable);
            } else setBlocked(true);
        }
        setToken(crypto.randomUUID());
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current || disabled || !placements.length) return;
        if (placements.length > 20)
            return showIssue(
                'Možeš poslati najviše 20 objava i Storyja odjednom.',
            );
        const problem = placements.find((item) => item.issue);
        if (problem?.issue) return showIssue(problem.issue, problem.target.id);
        const tooLong = stories.find(
            (item) => (item.target.body?.length ?? 0) > storyTextLimit,
        );
        if (tooLong)
            return showIssue(
                'Skrati tekst Storyja na 160 znakova.',
                tooLong.target.id,
            );
        if (needsTitle && !title.trim())
            return showIssue(
                'Unesi naslov za Reddit.',
                feeds.find((item) => item.definition?.requiresTitle)?.target.id,
            );
        if (needsLink && !url.trim())
            return showIssue(
                'Unesi poveznicu za objavu.',
                feeds.find((item) => item.target.postType === 'link')?.target
                    .id,
            );
        const data = new FormData();
        data.set('intent', intent);
        data.set('submissionToken', token);
        data.set('body', feeds.length ? body : '');
        data.set('mediaUrls', feeds.length ? mediaText : '');
        data.set('title', feeds.length ? title : '');
        data.set('url', feeds.length ? url : '');
        let scheduled: string | null = null;
        if (intent === 'schedule') {
            scheduled = futureSchedule(
                String(new FormData(event.currentTarget).get('scheduledAt')),
            );
            if (!scheduled) return showIssue('Odaberi vrijeme u budućnosti.');
            data.set('scheduledAt', scheduled);
        }
        setError('');
        submitting.current = true;
        setProcessing(
            placements.some(
                ({ placement, attachments, target }) =>
                    attachments.length &&
                    (frames[placement] ||
                        (placement === 'story' && target.body?.trim())),
            ),
        );
        startPublishing(async () => {
            let processingId: string | undefined;
            try {
                const targets = await prepareSocialTargets(
                    placements,
                    frames,
                    files.current,
                    (id) => {
                        processingId = id;
                    },
                );
                data.set('targets', JSON.stringify(targets));
            } catch (error) {
                submitting.current = false;
                showIssue(
                    error instanceof Error && error.name === 'Error'
                        ? error.message
                        : 'Obrada medija nije uspjela. Ponovno učitaj datoteku ili ukloni izmjene.',
                    processingId,
                );
                return;
            } finally {
                setProcessing(false);
            }
            try {
                const result = await publishAction(null, data);
                handleResult(result, scheduled ?? undefined);
                if (!result.ok) submitting.current = false;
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
                    <div
                        className={cx(
                            'min-w-0 space-y-4 p-4 sm:p-6',
                            preview && 'max-[900px]:space-y-1 max-[900px]:py-2',
                        )}
                    >
                        <div
                            className={cx(
                                preview && 'hidden min-[900px]:block',
                            )}
                        >
                            <PublishingFormatPicker
                                value={format}
                                disabled={disabled || !!retryIds}
                                onChange={selectFormat}
                            />
                        </div>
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
                                {copy.postType === 'story' &&
                                    ' Izvorni medij već sadrži dodani tekst.'}
                            </p>
                        )}
                        <ComposerChannels
                            compact={preview}
                            storyOnly={format === 'story'}
                            retrying={!!retryIds}
                            accounts={active}
                            channels={channels}
                            selectedId={channel?.id}
                            disabled={disabled}
                            onSelect={setSelectedId}
                            onChange={(items, id) => {
                                setDrafts(items);
                                setSelectedId(id);
                                setDirty(true);
                                setError('');
                                setPreview(false);
                            }}
                        />
                        {format !== 'feed' && (
                            <ComposerPlacementTabs
                                channels={channels}
                                feeds={feeds.length}
                                stories={stories.length}
                                placement={placement}
                                both={format === 'both'}
                                retrying={!!retryIds}
                                disabled={disabled}
                                preview={preview}
                                onSelect={editPlacement}
                            />
                        )}
                        <fieldset
                            disabled={pending || blocked}
                            className={cx(
                                'min-w-0 space-y-4',
                                preview && 'hidden min-[900px]:block',
                            )}
                        >
                            {(!channel || current) && (
                                <>
                                    <div className="overflow-hidden rounded-xl border bg-card focus-within:border-brand">
                                        <ComposerCaption
                                            current={current}
                                            story={story}
                                            custom={custom}
                                            shared={shared}
                                            disabled={disabled}
                                            canCustomize={
                                                (story ? stories : feeds)
                                                    .length > 1
                                            }
                                            onChange={
                                                story ? setStoryBody : setBody
                                            }
                                            onCustomize={customize}
                                        />
                                        {story &&
                                            format === 'both' &&
                                            !!feeds.length && (
                                                <div className="px-3 pb-3">
                                                    <Checkbox
                                                        label="Koristi medije objave"
                                                        checked={shareMedia}
                                                        disabled={disabled}
                                                        onCheckedChange={
                                                            changeSharing
                                                        }
                                                    />
                                                </div>
                                            )}
                                        {channel && (
                                            <SocialMediaUploadField
                                                key={
                                                    separate ? 'story' : 'feed'
                                                }
                                                provider={channel.provider}
                                                providerAccountKey={
                                                    channel.providerAccountKey
                                                }
                                                isUploading={uploading}
                                                onUploadingChange={setUploading}
                                                mediaUrlsText={
                                                    separate
                                                        ? storyMediaText
                                                        : mediaText
                                                }
                                                setMediaUrlsText={
                                                    separate
                                                        ? setStoryMediaText
                                                        : setMediaText
                                                }
                                                onUploaded={(url, file) =>
                                                    files.current.set(url, file)
                                                }
                                            />
                                        )}
                                    </div>
                                    {!!current?.attachments.length && (
                                        <ComposerFrame
                                            story={story}
                                            frame={frames[placement]}
                                            disabled={disabled}
                                            onChange={(frame) => {
                                                setFrames({
                                                    ...frames,
                                                    [placement]: frame,
                                                });
                                                setDirty(true);
                                                setError('');
                                            }}
                                        />
                                    )}
                                </>
                            )}
                            {channel &&
                                format === 'both' &&
                                !retryIds &&
                                storyDestination(channel) && (
                                    <SelectItems
                                        label="Format na ovom kanalu"
                                        items={publishingFormatOptions}
                                        searchable={false}
                                        value={channel.format ?? 'both'}
                                        disabled={disabled}
                                        onValueChange={(value) => {
                                            const choice =
                                                publishingFormatOptions.find(
                                                    (item) =>
                                                        item.value === value,
                                                );
                                            if (choice)
                                                updateChannel({
                                                    format: choice.value,
                                                });
                                        }}
                                    />
                                )}
                            {channel && (current || !channel.accountId) && (
                                <ComposerChannelFields
                                    lockDestination={!!retryIds}
                                    current={current ?? selectedChannel}
                                    accounts={active}
                                    media={story ? storyMedia : media}
                                    disabled={disabled}
                                    onChange={updateFields}
                                />
                            )}
                            {!story && (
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
                            )}
                        </fieldset>
                    </div>
                    <aside
                        className={cx(
                            'min-w-0 space-y-4 bg-muted/50 p-4 sm:p-6 min-[900px]:block min-[900px]:min-h-[min(60dvh,33.5rem)] min-[900px]:border-l',
                            !preview && 'hidden',
                        )}
                    >
                        <div className="space-y-4 min-[900px]:sticky min-[900px]:top-4">
                            <h3 className="hidden items-center gap-2 text-sm font-semibold min-[900px]:flex">
                                <Eye aria-hidden className="size-4" /> Pregled
                            </h3>
                            {current ? (
                                <SocialPostPreview
                                    key={current.target.id}
                                    frame={frames[placement]}
                                    provider={channel.provider}
                                    label={selected?.label ?? current.label}
                                    handle={
                                        selected?.handle || channel.destination
                                    }
                                    destination={channel.destination}
                                    postType={current.target.postType}
                                    title={story ? '' : title.trim()}
                                    body={(custom ?? shared).trim()}
                                    url={story ? '' : url.trim()}
                                    mediaUrls={current.attachments}
                                />
                            ) : (
                                <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
                                    <Layers
                                        className="size-9"
                                        strokeWidth={1.5}
                                        aria-hidden
                                    />
                                    {story
                                        ? 'Odaberi Instagram ili Facebook za pregled Storyja.'
                                        : 'Odaberi kanale za pregled objave.'}
                                </div>
                            )}
                        </div>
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
                {processing && (
                    <p role="status" className="border-t px-4 py-2 text-sm">
                        Priprema medija…
                    </p>
                )}
                {error && (
                    <p
                        role="alert"
                        className="border-t bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200 sm:px-6"
                    >
                        {error}
                    </p>
                )}
                <ComposerDelivery
                    initialScheduledAt={initialScheduledAt}
                    intent={intent}
                    onIntentChange={setIntent}
                    count={placements.length}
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
