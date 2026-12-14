'use client';

import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Clear,
    Edit,
    Eye,
    FileText,
    FontType,
    FullWidth,
    Minimize,
    MoreHorizontal,
    Paperclip,
    Remove,
    Send,
    Signature,
} from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import type { MDXEditorMethods } from '@mdxeditor/editor';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useEmailDraft } from '../EmailDraftProvider';
import { EmailPreviewFrame } from '../emails/EmailPreviewFrame';
import { submitEmailForm } from './actions';
import { EmailAddressFields } from './EmailAddressFields';
import { EmailAttachments } from './EmailAttachments';
import { EmailEditor } from './EmailEditor';
import { EmailFeedback } from './EmailFeedback';
import { EmailShortcuts } from './EmailShortcuts';
import {
    composeMessage,
    MAX_SUBJECT_LENGTH,
    parseRecipients,
    validateAttachments,
    validateEmailForm,
} from './emailForm';
import { previewEmail } from './preview';

export function EmailSendForm({
    from,
    recentRecipients = [],
}: {
    from: string;
    recentRecipients?: string[];
}) {
    const {
        draft,
        mode,
        setMode,
        signature,
        setSignature,
        quote,
        setQuote,
        revision,
        fileError,
        setFileError,
        edit,
        hasDraft,
        clear,
        result,
        sending,
        setSending,
        setResult,
    } = useEmailDraft();
    const [error, setError] = useState<ReturnType<typeof validateEmailForm>>();
    const [preview, setPreview] = useState<string>();
    const [previewing, setPreviewing] = useState(false);
    const [dragging, setDragging] = useState(false);
    const editorRef = useRef<MDXEditorMethods>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const formRef = useRef<HTMLFormElement>(null);
    const [formatting, setFormatting] = useState(false);
    const [shortcuts, setShortcuts] = useState(false);
    const expanded = mode === 'expanded';
    const outgoing = composeMessage(
        draft.message,
        signature ? from : '',
        quote,
    );
    const visible = mode === 'expanded' || mode === 'compact';
    useEffect(() => {
        if (visible)
            formRef.current
                ?.querySelector<HTMLInputElement>('[name=subject]')
                ?.focus();
    }, [visible]);
    const busy = sending || previewing;
    const locked = busy || Boolean(preview);
    const selected = new Set(
        [draft.to, draft.cc, draft.bcc]
            .flatMap(parseRecipients)
            .map((address) => address.toLowerCase()),
    );

    function update(fields: Parameters<typeof edit>[0]) {
        setError(undefined);
        edit(fields);
    }

    function reset() {
        clear();
        setPreview(undefined);
        setError(undefined);
    }

    async function send(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const problem = validateEmailForm({
            ...draft,
            message: draft.message.trim() || quote ? outgoing : '',
        });
        setError(problem);
        if (problem) {
            setPreview(undefined);
            requestAnimationFrame(() => {
                if (problem.field === 'message') editorRef.current?.focus();
                else
                    formRef.current
                        ?.querySelector<HTMLInputElement>(
                            `[name="${problem.field}"]`,
                        )
                        ?.focus();
            });
            return;
        }
        if (fileError) return;
        if (
            result &&
            !result.success &&
            result.uncertain &&
            !window.confirm(
                'Prethodna poruka možda je poslana. Želite li je ipak ponovno poslati?',
            )
        )
            return;
        const data = new FormData();
        for (const field of ['to', 'cc', 'bcc', 'subject', 'message'] as const)
            data.set(field, field === 'message' ? outgoing : draft[field]);
        setSending(true);
        setResult(undefined);
        try {
            const response = await submitEmailForm(
                draft.attachments,
                null,
                data,
            );
            if (response.success) reset();
            setResult(response);
        } catch {
            setResult({
                success: false,
                uncertain: true,
                error: 'Slanje nije potvrđeno. Prije ponovnog slanja provjerite status poruke.',
            });
        } finally {
            setSending(false);
        }
    }

    async function togglePreview() {
        if (preview) {
            setPreview(undefined);
            requestAnimationFrame(() => editorRef.current?.focus());
            return;
        }
        setPreviewing(true);
        setError(undefined);
        try {
            const html = await previewEmail(outgoing, draft.subject);
            if (!html) throw new Error();
            setPreview(html);
        } catch {
            setError({
                field: 'message',
                error: 'Pregled nije dostupan. Provjerite duljinu poruke i pokušajte ponovno.',
            });
        } finally {
            setPreviewing(false);
        }
    }

    function attach(files: FileList) {
        if (locked || !files.length) return;
        const next = [...draft.attachments, ...Array.from(files)];
        const problem = validateAttachments(next);
        setFileError(problem);
        if (!problem) update({ attachments: next });
    }

    const controls = (
        <div
            className={cx(
                'flex shrink-0 items-center gap-0.5 text-muted-foreground',
                !expanded && 'absolute top-2 right-2 z-10',
            )}
        >
            <IconButton
                title={hasDraft ? 'Odbaci skicu' : 'Zatvori'}
                type="button"
                size="sm"
                className={cx(
                    'size-7 rounded-md border',
                    !expanded && 'order-last ml-1',
                )}
                disabled={busy}
                onClick={() => {
                    if (
                        hasDraft &&
                        !window.confirm('Odbaciti skicu i sve priloge?')
                    )
                        return;
                    reset();
                    setMode('closed');
                }}
            >
                <Clear className="size-3.5" />
            </IconButton>
            <IconButton
                title={expanded ? 'Sažmi prozor' : 'Proširi na cijelu stranicu'}
                type="button"
                size="sm"
                className="size-7 rounded-md border"
                onClick={() => setMode(expanded ? 'compact' : 'expanded')}
            >
                {expanded ? (
                    <Minimize className="size-3.5" />
                ) : (
                    <FullWidth className="size-3.5" />
                )}
            </IconButton>
            <IconButton
                title="Minimiziraj"
                type="button"
                size="sm"
                className="size-7 rounded-md border"
                onClick={() => setMode('minimized')}
            >
                <Remove className="size-3.5" />
            </IconButton>
        </div>
    );
    return (
        <div
            role="dialog"
            aria-label="Novi email"
            className={cx(
                '@container/mail absolute z-20 rounded-xl border bg-card text-card-foreground',
                expanded
                    ? 'inset-0'
                    : 'right-2 bottom-2 h-[min(26rem,calc(100%-1rem))] w-[min(34rem,calc(100%-1rem))] @4xl/workspace:w-[clamp(24rem,41%,34rem)] shadow-xl',
                mode === 'minimized' && 'hidden',
            )}
        >
            <form
                ref={formRef}
                aria-label="Novi email"
                className={cx(
                    'flex h-full min-w-0 flex-col rounded-xl',
                    dragging && 'ring-2 ring-inset ring-ring',
                )}
                method="post"
                onSubmit={send}
                onKeyDownCapture={(event) => {
                    if (
                        event.nativeEvent.isComposing ||
                        (event.target instanceof Element &&
                            event.target.closest('[role=dialog]') !==
                                formRef.current?.parentElement)
                    )
                        return;
                    if (
                        event.key === 'Escape' &&
                        !busy &&
                        !event.defaultPrevented &&
                        !shortcuts
                    ) {
                        event.preventDefault();
                        setMode(hasDraft ? 'minimized' : 'closed');
                        return;
                    }
                    if (event.key !== 'Enter') return;
                    if (event.repeat && (event.metaKey || event.ctrlKey)) {
                        event.preventDefault();
                        return;
                    }
                    if (
                        (event.ctrlKey || event.metaKey) &&
                        !event.altKey &&
                        !event.shiftKey
                    ) {
                        event.preventDefault();
                        event.stopPropagation();
                        formRef.current?.requestSubmit();
                    } else if (
                        event.target instanceof HTMLInputElement &&
                        event.target.type === 'text'
                    ) {
                        event.preventDefault();
                        if (event.target.name === 'subject') {
                            if (!draft.to)
                                formRef.current
                                    ?.querySelector<HTMLInputElement>(
                                        '[name=to]',
                                    )
                                    ?.focus();
                            else editorRef.current?.focus();
                        }
                    }
                }}
                onDragOver={(event) => {
                    if (event.dataTransfer.types.includes('Files')) {
                        event.preventDefault();
                        if (!locked) setDragging(true);
                    }
                }}
                onDragLeave={(event) => {
                    if (
                        !(
                            event.relatedTarget instanceof Node &&
                            event.currentTarget.contains(event.relatedTarget)
                        )
                    )
                        setDragging(false);
                }}
                onDropCapture={(event) => {
                    if (!event.dataTransfer.types.includes('Files')) return;
                    event.preventDefault();
                    event.stopPropagation();
                    setDragging(false);
                    attach(event.dataTransfer.files);
                }}
            >
                {dragging && (
                    <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-lg border-2 border-dashed bg-card/95 font-medium">
                        Ispustite priloge ovdje
                    </div>
                )}

                <div
                    className={cx(
                        'flex shrink-0 items-center gap-0.5 px-2 py-2 text-muted-foreground',
                        expanded
                            ? 'flex-wrap justify-between'
                            : 'order-last border-t',
                    )}
                >
                    {controls}
                    <div className="ml-auto flex min-w-0 items-center gap-0.5">
                        <IconButton
                            type="button"
                            size="sm"
                            title="Oblikovanje"
                            aria-pressed={formatting}
                            disabled={locked}
                            className={cx(formatting && 'bg-muted')}
                            onClick={() => setFormatting(!formatting)}
                        >
                            <FontType className="size-4" />
                        </IconButton>
                        <Popper
                            side={expanded ? 'bottom' : 'top'}
                            align="start"
                            open={shortcuts}
                            onOpenChange={setShortcuts}
                            className="ph-no-capture ph-mask max-h-[min(24rem,65dvh)] max-w-[90vw] overflow-y-auto"
                            trigger={
                                <IconButton
                                    type="button"
                                    size="sm"
                                    title="Prečaci za pisanje"
                                    disabled={locked}
                                >
                                    <FileText className="size-4" />
                                </IconButton>
                            }
                        >
                            <EmailShortcuts
                                recipients={recentRecipients
                                    .filter(
                                        (address) =>
                                            !selected.has(
                                                address.toLowerCase(),
                                            ),
                                    )
                                    .slice(0, 5)}
                                disabled={locked}
                                onAdd={(address) => {
                                    setShortcuts(false);
                                    update({
                                        to: [
                                            ...parseRecipients(draft.to),
                                            address,
                                            '',
                                        ].join(','),
                                    });
                                    document.getElementById('to')?.focus();
                                }}
                                onInsert={(text) => {
                                    setShortcuts(false);
                                    const message = [
                                        draft.message.trimEnd(),
                                        text,
                                    ]
                                        .filter(Boolean)
                                        .join('\n\n');
                                    editorRef.current?.setMarkdown(message);
                                    update({ message });
                                    editorRef.current?.focus(undefined, {
                                        defaultSelection: 'rootEnd',
                                    });
                                }}
                            />
                        </Popper>
                        <IconButton
                            title="Dodaj prilog (do 4 MB)"
                            type="button"
                            size="sm"
                            disabled={locked}
                            onClick={() => fileInput.current?.click()}
                        >
                            <Paperclip className="size-4" />
                        </IconButton>
                        <IconButton
                            title="Potpis"
                            type="button"
                            size="sm"
                            aria-pressed={signature}
                            disabled={locked}
                            onClick={() => setSignature(!signature)}
                            className={cx(
                                signature &&
                                    'text-emerald-700 dark:text-emerald-400',
                            )}
                        >
                            <Signature className="size-4" />
                        </IconButton>
                        <IconButton
                            title={preview ? 'Uredi' : 'Pregled'}
                            type="button"
                            size="sm"
                            disabled={busy || (!draft.message.trim() && !quote)}
                            loading={previewing}
                            onClick={togglePreview}
                        >
                            {preview ? (
                                <Edit className="size-4" />
                            ) : (
                                <Eye className="size-4" />
                            )}
                        </IconButton>
                        <span
                            className="ml-1 min-w-0 truncate border-l pl-2 text-right text-xs"
                            title={from}
                        >
                            {from}
                            <span className="block text-[10px] uppercase">
                                Tim Gredice
                            </span>
                        </span>
                        <IconButton
                            type="submit"
                            size="sm"
                            aria-label="Pošalji"
                            disabled={busy || Boolean(fileError)}
                            loading={sending}
                            title="Pošalji (Ctrl/⌘ + Enter)"
                            aria-keyshortcuts="Control+Enter Meta+Enter"
                        >
                            <Send className="size-4" />
                        </IconButton>
                    </div>
                </div>
                <div
                    className={cx(
                        'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2',
                        expanded ? 'pt-4 @2xl/mail:px-16' : 'pt-2',
                    )}
                >
                    <div className={cx(!expanded && 'pr-24')}>
                        <input
                            type="text"
                            name="subject"
                            aria-label="Naslov"
                            className={cx(
                                'block h-8 w-full truncate bg-transparent font-semibold outline-hidden placeholder:text-muted-foreground focus-visible:underline focus-visible:decoration-ring/50 focus-visible:underline-offset-4',
                                expanded
                                    ? 'text-2xl tracking-tight'
                                    : 'text-sm',
                            )}
                            placeholder="Naslov poruke"
                            disabled={locked}
                            maxLength={MAX_SUBJECT_LENGTH}
                            aria-required
                            aria-invalid={error?.field === 'subject'}
                            value={draft.subject}
                            onChange={(event) =>
                                update({ subject: event.target.value })
                            }
                        />
                    </div>
                    <EmailAddressFields
                        key={revision}
                        disabled={locked}
                        onChange={update}
                        invalidField={error?.field}
                    />
                    <div className="min-w-0 pt-3">
                        <div
                            hidden={Boolean(preview)}
                            className={cx(
                                !formatting && '[&_[role=toolbar]]:hidden!',
                            )}
                        >
                            <EmailEditor
                                key={revision}
                                editorRef={editorRef}
                                disabled={busy}
                                message={draft.message}
                                onChange={(message) => update({ message })}
                            />
                            {signature && (
                                <div className="mt-2 text-sm leading-5">
                                    Tim Gredice
                                    <br />
                                    <span className="text-blue-600 [overflow-wrap:anywhere] dark:text-blue-400">
                                        {from}
                                    </span>
                                </div>
                            )}
                            {quote && (
                                <details className="mt-3 text-xs text-muted-foreground">
                                    <summary
                                        title="Izvorna poruka uključena u slanje"
                                        aria-label="Izvorna poruka uključena u slanje"
                                        className="w-fit cursor-pointer list-none rounded-lg bg-muted px-1"
                                    >
                                        <MoreHorizontal className="size-4" />
                                    </summary>
                                    <Button
                                        size="sm"
                                        variant="plain"
                                        type="button"
                                        disabled={locked}
                                        onClick={() => setQuote('')}
                                    >
                                        Ukloni izvornu poruku
                                    </Button>
                                    <blockquote className="whitespace-pre-wrap border-l-2 pl-3 [overflow-wrap:anywhere]">
                                        {quote}
                                    </blockquote>
                                </details>
                            )}
                        </div>
                        {preview && (
                            <EmailPreviewFrame
                                documentHtml={preview}
                                className={
                                    expanded
                                        ? 'h-[55dvh] border-0'
                                        : 'h-56 border-0'
                                }
                            />
                        )}
                    </div>
                    <fieldset disabled={locked} className="min-w-0">
                        <EmailAttachments
                            files={draft.attachments}
                            onRemove={(index) => {
                                update({
                                    attachments: draft.attachments.filter(
                                        (_, i) => i !== index,
                                    ),
                                });
                            }}
                        />
                        <input
                            type="file"
                            ref={fileInput}
                            multiple
                            hidden
                            onChange={(event) => {
                                if (event.target.files)
                                    attach(event.target.files);
                                event.target.value = '';
                            }}
                        />
                    </fieldset>
                </div>
                <div className="max-h-[30%] overflow-auto px-4">
                    <EmailFeedback error={error?.error} />
                </div>
            </form>
        </div>
    );
}
