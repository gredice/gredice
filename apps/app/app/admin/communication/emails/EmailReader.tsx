import type { SelectEmailMessage } from '@gredice/storage';
import { Avatar } from '@gredice/ui/Avatar';
import { Down, ExternalLink, Paperclip } from '@gredice/ui/icons';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import Link from 'next/link';
import { NoDataPlaceholder } from '../../../../components/shared/placeholders/NoDataPlaceholder';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { isEmailAddress } from '../inbox/emailForm';
import { EmailPreviewFrame } from './EmailPreviewFrame';
import { EmailReplyActions } from './EmailReplyActions';
import type { emailListQuery } from './emailListQuery';
import {
    emailStatusLabels,
    formatEmailAttachmentSize,
    formatEmailRecipient,
} from './emailPresentation';
import { emailPreviewDocument } from './emailPreviewDocument';

type ReaderMessage = Pick<
    SelectEmailMessage,
    | 'id'
    | 'status'
    | 'subject'
    | 'fromAddress'
    | 'recipients'
    | 'sentAt'
    | 'createdAt'
    | 'attachments'
    | 'htmlBody'
    | 'textBody'
> & { templateName?: string | null };

export function EmailReader({
    email,
    query,
}: {
    email: ReaderMessage;
    query?: ReturnType<typeof emailListQuery>;
}) {
    const { recipients, htmlBody, textBody, fromAddress } = email;
    const address =
        recipients.to.length === 1 ? recipients.to[0].address : undefined;
    const html = htmlBody?.trim() && (
        <EmailPreviewFrame
            documentHtml={emailPreviewDocument(htmlBody)}
            className="rounded-none border-0"
        />
    );
    const text = textBody?.trim() && (
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed">
            {textBody}
        </p>
    );
    const status = emailStatusLabels[email.status];
    const sender = fromAddress.endsWith('@obavijesti.gredice.com')
        ? 'Gredice'
        : fromAddress;
    return (
        <article
            key={email.id}
            className="group/reader min-w-0 pb-4 [overflow-wrap:anywhere]"
        >
            <h2 className="sticky top-0 z-[1] border-b bg-card py-3.5 pl-4 pr-12 font-semibold leading-5">
                {email.subject || `Email #${email.id}`}
            </h2>
            <header className="space-y-3 px-4 py-4">
                <details className="group/headers">
                    <summary className="flex cursor-pointer list-none items-start gap-2 text-sm [&::-webkit-details-marker]:hidden">
                        <Avatar
                            aria-hidden
                            className="size-8 shrink-0 border-none bg-emerald-50 text-emerald-900"
                        >
                            {sender === 'Gredice'
                                ? '🌻'
                                : sender[0]?.toUpperCase()}
                        </Avatar>
                        <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 font-semibold">
                                <span className="truncate" title={fromAddress}>
                                    {sender}
                                </span>
                                <Down className="size-3.5 shrink-0 text-muted-foreground group-open/headers:rotate-180" />
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                                Za{' '}
                                <span className="text-blue-600 dark:text-blue-400">
                                    {recipients.to[0]?.displayName ||
                                        recipients.to[0]?.address ||
                                        'Bez primatelja'}
                                </span>
                                {recipients.to.length > 1 &&
                                    ` +${recipients.to.length - 1}`}
                            </span>
                        </span>
                        <span className="max-w-[40%] text-right text-xs tabular-nums text-muted-foreground">
                            {email.status === 'sent' ? (
                                <span
                                    title={status}
                                    className="mr-1.5 inline-block size-1.5 rounded-full bg-emerald-500 align-middle"
                                />
                            ) : (
                                <span className="block font-medium text-foreground">
                                    {status}
                                </span>
                            )}
                            <LocalDateTime
                                format={{
                                    day: 'numeric',
                                    month: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    timeZone: 'Europe/Zagreb',
                                }}
                            >
                                {email.sentAt ?? email.createdAt}
                            </LocalDateTime>
                        </span>
                    </summary>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 pl-2 text-xs leading-5 sm:pl-10 [&_dt]:text-muted-foreground">
                        <dt>Od</dt>
                        <dd>{fromAddress}</dd>
                        {[
                            { label: 'Za', addresses: recipients.to },
                            { label: 'Cc', addresses: recipients.cc },
                            { label: 'Bcc', addresses: recipients.bcc },
                            { label: 'Odgovor', addresses: recipients.replyTo },
                        ].map(({ label, addresses }) =>
                            addresses?.length ? (
                                <div key={label} className="contents">
                                    <dt>{label}</dt>
                                    <dd>
                                        {addresses
                                            .map(formatEmailRecipient)
                                            .join(', ')}
                                    </dd>
                                </div>
                            ) : null,
                        )}
                        <dt>Status</dt>
                        <dd>{status}</dd>
                        <dt>{email.sentAt ? 'Poslano u' : 'Kreirano'}</dt>
                        <dd>
                            <LocalDateTime>
                                {email.sentAt ?? email.createdAt}
                            </LocalDateTime>
                        </dd>
                        {email.templateName && (
                            <>
                                <dt>Predložak</dt>
                                <dd>{email.templateName}</dd>
                            </>
                        )}
                    </dl>
                    <div className="mt-2 flex flex-wrap items-center gap-3 pl-2 text-xs text-blue-600 sm:pl-10 dark:text-blue-400">
                        {html && text && (
                            <label className="flex cursor-pointer items-center gap-1.5">
                                <input
                                    type="checkbox"
                                    className="accent-blue-600"
                                    name="plainText"
                                />
                                Običan tekst
                            </label>
                        )}
                        {query && (
                            <Link
                                className="inline-flex items-center gap-1 hover:underline"
                                prefetch={false}
                                href={listHref(
                                    KnownPages.CommunicationEmail(email.id),
                                    query,
                                )}
                            >
                                Detalji slanja{' '}
                                <ExternalLink className="size-3.5" />
                            </Link>
                        )}
                    </div>
                </details>
                {email.attachments.length > 0 && (
                    <ul
                        aria-label="Prilozi"
                        className="flex flex-wrap gap-2 text-xs"
                    >
                        {email.attachments.map((file, index) => (
                            <li
                                // biome-ignore lint/suspicious/noArrayIndexKey: The immutable send log can contain repeated file names.
                                key={index}
                                title={file.contentType}
                                className="flex max-w-full items-center gap-1.5 rounded-md bg-muted px-2 py-1.5"
                            >
                                <Paperclip
                                    aria-hidden
                                    className="size-3.5 shrink-0 text-muted-foreground"
                                />
                                <span className="min-w-0">{file.name}</span>
                                {file.size != null && (
                                    <span className="shrink-0 text-muted-foreground">
                                        {formatEmailAttachmentSize(file.size)}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </header>
            <div className="px-4">
                {html && text ? (
                    <>
                        <div className="group-has-[:checked]/reader:hidden">
                            {html}
                        </div>
                        <div className="hidden group-has-[:checked]/reader:block">
                            {text}
                        </div>
                    </>
                ) : (
                    html ||
                    text || (
                        <NoDataPlaceholder>
                            Poruka nema sadržaja.
                        </NoDataPlaceholder>
                    )
                )}
                {query && (
                    <EmailReplyActions
                        address={
                            address && isEmailAddress(address)
                                ? address
                                : undefined
                        }
                        subject={email.subject}
                        text={textBody?.trim() || ''}
                    />
                )}
            </div>
        </article>
    );
}
