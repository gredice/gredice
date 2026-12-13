import type { SelectEmailMessage } from '@gredice/storage';
import { Paperclip } from '@gredice/ui/icons';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import { NoDataPlaceholder } from '../../../../components/shared/placeholders/NoDataPlaceholder';
import { EmailPreviewFrame } from './EmailPreviewFrame';
import { EmailStatusBadge } from './EmailStatusBadge';
import {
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
>;

export function EmailReader({ email }: { email: ReaderMessage }) {
    const { recipients, htmlBody, textBody } = email;
    const html = htmlBody?.trim() && (
        <EmailPreviewFrame documentHtml={emailPreviewDocument(htmlBody)} />
    );
    const text = textBody?.trim() && (
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed">
            {textBody}
        </p>
    );

    return (
        <article
            key={email.id}
            className="min-w-0 space-y-4 [overflow-wrap:anywhere]"
        >
            <header className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <EmailStatusBadge status={email.status} />
                    <span className="text-xs tabular-nums text-muted-foreground">
                        {!email.sentAt && 'Kreirano '}
                        <LocalDateTime>
                            {email.sentAt ?? email.createdAt}
                        </LocalDateTime>
                    </span>
                </div>
                <Typography
                    level="h2"
                    semiBold
                    className="text-xl leading-tight"
                >
                    {email.subject || `Email #${email.id}`}
                </Typography>
                <dl className="grid gap-1 pt-1.5 text-sm">
                    <div className="flex gap-2">
                        <dt className="w-8 shrink-0 text-muted-foreground">
                            Od
                        </dt>
                        <dd>{email.fromAddress}</dd>
                    </div>
                    {[
                        { label: 'Za', addresses: recipients.to },
                        { label: 'Cc', addresses: recipients.cc },
                        { label: 'Bcc', addresses: recipients.bcc },
                    ].map(({ label, addresses }) =>
                        addresses?.length ? (
                            <div key={label} className="flex gap-2">
                                <dt className="w-8 shrink-0 text-muted-foreground">
                                    {label}
                                </dt>
                                <dd className="min-w-0">
                                    {formatEmailRecipient(addresses[0])}
                                    {addresses.length > 1 && (
                                        <details>
                                            <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                                                Još {addresses.length - 1}
                                            </summary>
                                            <span>
                                                {addresses
                                                    .slice(1)
                                                    .map(formatEmailRecipient)
                                                    .join(', ')}
                                            </span>
                                        </details>
                                    )}
                                </dd>
                            </div>
                        ) : null,
                    )}
                </dl>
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
            <div className="border-t pt-4">
                {html && text ? (
                    <Tabs defaultValue="preview">
                        <TabsList aria-label="Prikaz poruke">
                            <TabsTrigger value="preview">Pregled</TabsTrigger>
                            <TabsTrigger value="text">Običan tekst</TabsTrigger>
                        </TabsList>
                        <TabsContent value="preview">{html}</TabsContent>
                        <TabsContent value="text" className="pt-2">
                            {text}
                        </TabsContent>
                    </Tabs>
                ) : (
                    html ||
                    text || (
                        <NoDataPlaceholder>
                            Poruka nema sadržaja.
                        </NoDataPlaceholder>
                    )
                )}
            </div>
        </article>
    );
}
