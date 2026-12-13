'use client';

import { Avatar } from '@gredice/ui/Avatar';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Delete, Edit, Eye, Paperclip, Send } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { MDXEditorMethods } from '@mdxeditor/editor';
import { type FormEvent, useRef, useState } from 'react';
import { useEmailDraft } from '../EmailDraftProvider';
import { EmailPreviewFrame } from '../emails/EmailPreviewFrame';
import { submitEmailForm } from './actions';
import { EmailAddressFields } from './EmailAddressFields';
import { EmailAttachments } from './EmailAttachments';
import { EmailEditor } from './EmailEditor';
import { EmailFeedback } from './EmailFeedback';
import { EmailShortcuts } from './EmailShortcuts';
import {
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
        const problem = validateEmailForm(draft);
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
            data.set(field, draft[field]);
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
            const html = await previewEmail(draft.message, draft.subject);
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

    return (
        <div className="@container/mail min-w-0">
            <div className="grid min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm @3xl/mail:grid-cols-[minmax(0,1fr)_16rem] @5xl/mail:grid-cols-[minmax(0,1fr)_19rem]">
                <form
                    ref={formRef}
                    aria-label="Novi email"
                    className={cx(
                        'relative flex min-w-0 flex-col px-3 py-4 sm:px-5 sm:py-5',
                        dragging && 'ring-2 ring-inset ring-ring',
                    )}
                    method="post"
                    onSubmit={send}
                    onKeyDownCapture={(event) => {
                        if (
                            event.key !== 'Enter' ||
                            event.nativeEvent.isComposing ||
                            (event.target instanceof Element &&
                                event.target.closest('[role=dialog]'))
                        )
                            return;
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
                            if (event.target.name === 'subject')
                                editorRef.current?.focus();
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
                                event.currentTarget.contains(
                                    event.relatedTarget,
                                )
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
                    <div className="flex min-w-0 items-center gap-3 border-b pb-4">
                        <Avatar
                            aria-hidden
                            className="border-none bg-emerald-100 font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
                        >
                            {from.slice(0, 1).toUpperCase()}
                        </Avatar>
                        <div className="min-w-0 flex-1">
                            <h1 className="font-semibold">
                                {preview ? 'Pregled poruke' : 'Novi email'}
                            </h1>
                            <div
                                className="truncate text-sm text-muted-foreground"
                                title={from}
                            >
                                Od {from}
                            </div>
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            variant="outlined"
                            disabled={busy || !draft.message.trim()}
                            loading={previewing}
                            onClick={togglePreview}
                            startDecorator={
                                preview ? (
                                    <Edit className="size-4" />
                                ) : (
                                    <Eye className="size-4" />
                                )
                            }
                        >
                            {preview ? 'Uredi' : 'Pregled'}
                        </Button>
                    </div>
                    <EmailAddressFields
                        key={revision}
                        disabled={locked}
                        onChange={update}
                        invalidField={error?.field}
                    />
                    <div className="min-w-0 flex-1 py-3">
                        <div hidden={Boolean(preview)}>
                            <EmailEditor
                                key={revision}
                                editorRef={editorRef}
                                disabled={busy}
                                message={draft.message}
                                onChange={(message) => update({ message })}
                            />
                        </div>
                        {preview && (
                            <EmailPreviewFrame
                                documentHtml={preview}
                                className="h-[clamp(16rem,39dvh,36rem)]"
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
                    <EmailFeedback error={error?.error} />
                    <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                        <Button
                            type="submit"
                            disabled={busy || Boolean(fileError)}
                            loading={sending}
                            title="Pošalji (Ctrl/⌘ + Enter)"
                            aria-keyshortcuts="Control+Enter Meta+Enter"
                            startDecorator={<Send className="size-4" />}
                        >
                            Pošalji
                        </Button>
                        <Button
                            type="button"
                            variant="plain"
                            className="px-2"
                            disabled={locked}
                            title="Dodaj prilog (do 4 MB)"
                            onClick={() => fileInput.current?.click()}
                            startDecorator={<Paperclip className="size-4" />}
                        >
                            Priloži
                        </Button>
                        <IconButton
                            title="Odbaci skicu"
                            type="button"
                            color="danger"
                            className="ml-auto"
                            disabled={!hasDraft || busy}
                            onClick={() => {
                                if (
                                    window.confirm(
                                        'Odbaciti skicu i sve priloge?',
                                    )
                                )
                                    reset();
                            }}
                        >
                            <Delete className="size-4" />
                        </IconButton>
                    </div>
                </form>
                <EmailShortcuts
                    recipients={recentRecipients
                        .filter(
                            (address) => !selected.has(address.toLowerCase()),
                        )
                        .slice(0, 5)}
                    disabled={locked}
                    onAdd={(address) => {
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
                        const message = [draft.message.trimEnd(), text]
                            .filter(Boolean)
                            .join('\n\n');
                        editorRef.current?.setMarkdown(message);
                        update({ message });
                        editorRef.current?.focus(undefined, {
                            defaultSelection: 'rootEnd',
                        });
                    }}
                />
            </div>
        </div>
    );
}
