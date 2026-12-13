import { getEmailMessage } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { ArrowLeft } from '@gredice/ui/icons';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Stack } from '@gredice/ui/Stack';
import { notFound } from 'next/navigation';
import {
    EntityDetailsPanelCard,
    EntityDetailsPropertiesLayout,
    EntityDetailsPropertiesPanel,
    EntityDetailsPropertiesProvider,
    EntityDetailsPropertiesToggle,
} from '../../../../../components/admin/details';
import { AdminPageHeader } from '../../../../../components/admin/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { AdminPageTitle } from '../../../../../components/admin/navigation/AdminPageTitle';
import { NoDataPlaceholder } from '../../../../../components/shared/placeholders/NoDataPlaceholder';
import { auth } from '../../../../../lib/auth/auth';
import { listHref } from '../../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../../src/KnownPages';
import { parsePositiveIntegerRouteParam } from '../../../../../src/routeParams';
import { isEmailAddress } from '../../inbox/emailForm';
import { EmailFollowUp } from '../EmailFollowUp';
import { EmailReader } from '../EmailReader';
import { emailListQuery } from '../emailListQuery';
import {
    formatEmailAttachmentSize,
    formatEmailRecipient,
} from '../emailPresentation';

export const dynamic = 'force-dynamic';

export default async function EmailDetailPage({
    params,
    searchParams,
}: PageProps<'/admin/communication/emails/[emailId]'>) {
    await auth(['admin']);

    const id = parsePositiveIntegerRouteParam((await params).emailId);
    if (!id || id > 2147483647) notFound();

    const email = await getEmailMessage(id);
    if (email?.provider !== 'acs') notFound();

    const title = email.subject || `Email #${email.id}`;
    const query = emailListQuery(await searchParams);
    const list = listHref(KnownPages.CommunicationEmails, query);
    const address =
        email.recipients.to.length === 1
            ? email.recipients.to[0].address
            : undefined;
    const propertiesPanel = (
        <EntityDetailsPropertiesPanel>
            <EntityDetailsPanelCard title="Detalji slanja">
                <dl className="space-y-3 px-4 pb-4 text-sm [overflow-wrap:anywhere]">
                    {[
                        { label: 'Šalje', value: email.fromAddress },
                        { label: 'Tip', value: email.messageType },
                        { label: 'Predložak', value: email.templateName },
                        {
                            label: 'Provider ID',
                            value: email.providerMessageId,
                        },
                        {
                            label: 'Status pružatelja',
                            value: email.providerStatus,
                        },
                        { label: 'Kreirano', value: email.createdAt },
                        { label: 'Zadnji pokušaj', value: email.lastAttemptAt },
                        { label: 'Poslano', value: email.sentAt },
                        { label: 'Dovršeno', value: email.completedAt },
                        { label: 'Odbijeno', value: email.bouncedAt },
                    ].map(({ label, value }) => (
                        <div key={label}>
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd>
                                {value instanceof Date ? (
                                    <LocalDateTime>{value}</LocalDateTime>
                                ) : (
                                    value || '—'
                                )}
                            </dd>
                        </div>
                    ))}
                    {(email.errorMessage || email.errorCode) && (
                        <div className="text-destructive">
                            <dt>Greška</dt>
                            <dd>{email.errorMessage}</dd>
                            {email.errorCode && <dd>Kod: {email.errorCode}</dd>}
                        </div>
                    )}
                </dl>
            </EntityDetailsPanelCard>
            <EntityDetailsPanelCard title="Primatelji">
                <dl className="space-y-3 px-4 pb-4 text-sm [overflow-wrap:anywhere]">
                    {[
                        { label: 'Za', addresses: email.recipients.to },
                        { label: 'Cc', addresses: email.recipients.cc },
                        { label: 'Bcc', addresses: email.recipients.bcc },
                        {
                            label: 'Reply-To',
                            addresses: email.recipients.replyTo,
                        },
                    ].map(({ label, addresses }) =>
                        addresses?.length ? (
                            <div key={label}>
                                <dt className="text-muted-foreground">
                                    {label}
                                </dt>
                                <dd>
                                    {addresses
                                        .map(formatEmailRecipient)
                                        .join(', ')}
                                </dd>
                            </div>
                        ) : null,
                    )}
                </dl>
            </EntityDetailsPanelCard>
            {email.attachments.length > 0 && (
                <EntityDetailsPanelCard title="Prilozi">
                    <ul className="space-y-3 px-4 pb-4 text-sm [overflow-wrap:anywhere]">
                        {email.attachments.map((file, index) => (
                            // biome-ignore lint/suspicious/noArrayIndexKey: The immutable send log can contain repeated file names.
                            <li key={index}>
                                <p>{file.name}</p>
                                <p className="text-muted-foreground">
                                    {file.contentType || 'Nepoznato'}
                                    {file.size != null &&
                                        ` · ${formatEmailAttachmentSize(file.size)}`}
                                </p>
                            </li>
                        ))}
                    </ul>
                </EntityDetailsPanelCard>
            )}
            <EntityDetailsPanelCard title="Dodatni podaci">
                <div className="px-4 pb-4">
                    {email.metadata &&
                    Object.keys(email.metadata).length > 0 ? (
                        <pre className="whitespace-pre-wrap rounded-md bg-muted p-4 text-sm [overflow-wrap:anywhere]">
                            {JSON.stringify(email.metadata, null, 2)}
                        </pre>
                    ) : (
                        <NoDataPlaceholder>
                            Nema dodatnih podataka
                        </NoDataPlaceholder>
                    )}
                </div>
            </EntityDetailsPanelCard>
        </EntityDetailsPropertiesPanel>
    );

    return (
        <EntityDetailsPropertiesProvider>
            <Stack spacing={4}>
                <AdminPageTitle title={title} />
                <AdminPageHeader
                    breadcrumbs={
                        <Breadcrumbs
                            items={[
                                {
                                    label: (
                                        <AdminBreadcrumbLevelSelector
                                            currentHref={list}
                                        />
                                    ),
                                },
                                { label: `Email #${email.id}` },
                            ]}
                        />
                    }
                    actions={<EntityDetailsPropertiesToggle />}
                    heading={title}
                />
                <EntityDetailsPropertiesLayout properties={propertiesPanel}>
                    <Stack spacing={3}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Button
                                href={list}
                                variant="plain"
                                size="sm"
                                startDecorator={
                                    <ArrowLeft className="size-4" />
                                }
                                className="self-start"
                            >
                                Poslani emailovi
                            </Button>
                            {address && isEmailAddress(address) && (
                                <EmailFollowUp
                                    address={address}
                                    query={query}
                                />
                            )}
                        </div>
                        <Card className="min-w-0 p-4 sm:p-6">
                            <EmailReader email={email} />
                        </Card>
                    </Stack>
                </EntityDetailsPropertiesLayout>
            </Stack>
        </EntityDetailsPropertiesProvider>
    );
}
