import { getReceipt } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Button } from '@gredice/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
    EntityDetailsPanelCard,
    EntityDetailsPropertiesLayout,
    EntityDetailsPropertiesPanel,
    EntityDetailsPropertiesProvider,
    EntityDetailsPropertiesToggle,
    EntityDetailsPropertyList,
    type EntityDetailsPropertyListItem,
} from '../../../../components/admin/details';
import { AdminPageHeader } from '../../../../components/admin/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { AdminPageTitle } from '../../../../components/admin/navigation/AdminPageTitle';
import { ConfirmActionButton } from '../../../../components/shared/ConfirmActionButton';
import { Field } from '../../../../components/shared/fields/Field';
import { FieldSet } from '../../../../components/shared/fields/FieldSet';
import { auth } from '../../../../lib/auth/auth';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { FinanceRecordHeader } from '../../billing/FinanceRecordHeader';
import { financeListContext } from '../../billing/financeQuery';
import { formatBillingMoney } from '../../billing/previews/billingPreviewModel';
import { fiscalizeReceiptAction } from './actions';
import { ReceiptActions } from './ReceiptActions';

export const dynamic = 'force-dynamic';

function getCisStatusColor(cisStatus: string) {
    switch (cisStatus) {
        case 'pending':
            return 'warning';
        case 'confirmed':
            return 'success';
        case 'failed':
            return 'error';
        default:
            return 'neutral';
    }
}

function getCisStatusLabel(cisStatus: string) {
    switch (cisStatus) {
        case 'pending':
            return 'Na čekanju';
        case 'confirmed':
            return 'Potvrđeno';
        case 'failed':
            return 'Neuspješno';
        default:
            return cisStatus;
    }
}

export default async function ReceiptPage({
    params,
    searchParams,
}: PageProps<'/admin/receipts/[receiptId]'>) {
    await auth(['admin']);
    const detailParams = financeListContext(await searchParams);
    const { receiptId } = await params;
    const receiptIdNumber = parseInt(receiptId, 10);
    if (Number.isNaN(receiptIdNumber)) {
        notFound();
    }

    const receipt = await getReceipt(receiptIdNumber);
    if (!receipt) {
        notFound();
    }

    const fiscalizeReceiptActionBound = fiscalizeReceiptAction.bind(
        null,
        receiptIdNumber,
    );
    const isFiscalized = receipt.cisStatus === 'confirmed' && receipt.jir;
    const propertyItems: EntityDetailsPropertyListItem[] = [
        { id: 'id', label: 'Račun ID', value: receipt.id, mono: true },
        {
            id: 'receipt-number',
            label: 'Broj računa',
            value: receipt.receiptNumber,
            mono: true,
        },
        { id: 'created-at', label: 'Kreiran', value: receipt.createdAt },
        { id: 'updated-at', label: 'Ažuriran', value: receipt.updatedAt },
        {
            id: 'invoice',
            label: 'Ponuda broj',
            value: receipt.invoice?.invoiceNumber || `#${receipt.invoiceId}`,
        },
    ];
    const propertiesPanel = (
        <EntityDetailsPropertiesPanel>
            <EntityDetailsPanelCard title="Detalji">
                <EntityDetailsPropertyList items={propertyItems} />
            </EntityDetailsPanelCard>
        </EntityDetailsPropertiesPanel>
    );

    return (
        <EntityDetailsPropertiesProvider>
            <Stack spacing={4}>
                <AdminPageTitle
                    title={`Fiskalni račun ${receipt.receiptNumber || `#${receipt.id}`}`}
                />
                <h1 className="sr-only">Fiskalni račun #{receipt.id}</h1>
                <AdminPageHeader
                    breadcrumbs={
                        <Breadcrumbs
                            items={[
                                {
                                    label: <AdminBreadcrumbLevelSelector />,
                                },
                                { label: `Fiskalni račun #${receipt.id}` },
                            ]}
                        />
                    }
                    actions={
                        <Row className="items-center" spacing={2}>
                            <Button
                                href={listHref(KnownPages.BillingPreviews, {
                                    ...detailParams,
                                    source: 'receipt',
                                    receiptId: receipt.id,
                                })}
                                size="sm"
                                variant="outlined"
                            >
                                Pregled
                            </Button>
                            <ReceiptActions receipt={receipt} />
                            <EntityDetailsPropertiesToggle />
                        </Row>
                    }
                    heading={`Fiskalni račun #${receipt.id}`}
                />

                <FinanceRecordHeader
                    kind="receipts"
                    reference={`Fiskalni račun ${receipt.yearReceiptNumber}`}
                    status={receipt.cisStatus}
                    params={await searchParams}
                />
                <EntityDetailsPropertiesLayout properties={propertiesPanel}>
                    <Row spacing={4} alignItems="stretch">
                        <Stack spacing={4} className="flex-1">
                            {/* Receipt Details */}
                            <Card>
                                <CardHeader>
                                    <Row
                                        spacing={4}
                                        justifyContent="space-between"
                                    >
                                        <CardTitle>Fiskalni podaci</CardTitle>
                                        {!isFiscalized && (
                                            <ConfirmActionButton
                                                action={
                                                    fiscalizeReceiptActionBound
                                                }
                                                confirmLabel="Fiskaliziraj račun"
                                                dialogTitle="Fiskalizacija računa"
                                                errorMessage="Fiskalizacija nije uspjela. Pokušaj ponovno."
                                                explanation={`Račun na ${formatBillingMoney(receipt.totalAmount, receipt.currency)} šalje se Poreznoj upravi na potvrdu. Potvrđen račun više ne možeš obrisati. To se ne može poništiti.`}
                                                question={`Fiskalizirati račun ${receipt.yearReceiptNumber}?`}
                                            >
                                                Fiskaliziraj račun
                                            </ConfirmActionButton>
                                        )}
                                    </Row>
                                </CardHeader>
                                <CardContent>
                                    <Stack spacing={4}>
                                        <FieldSet>
                                            <Field
                                                name="JIR"
                                                value={receipt.jir || '-'}
                                                mono
                                            />
                                            <Field
                                                name="ZKI"
                                                value={receipt.zki || '-'}
                                                mono
                                            />
                                        </FieldSet>
                                        <FieldSet>
                                            <Field
                                                name="CIS Status"
                                                value={
                                                    <Chip
                                                        color={getCisStatusColor(
                                                            receipt.cisStatus,
                                                        )}
                                                        className="w-fit"
                                                    >
                                                        {getCisStatusLabel(
                                                            receipt.cisStatus,
                                                        )}
                                                    </Chip>
                                                }
                                            />
                                            <Field
                                                name="Datum fiskalizacije"
                                                value={
                                                    receipt.cisTimestamp ? (
                                                        <LocalDateTime>
                                                            {
                                                                receipt.cisTimestamp
                                                            }
                                                        </LocalDateTime>
                                                    ) : (
                                                        '-'
                                                    )
                                                }
                                            />
                                            {receipt.cisErrorMessage && (
                                                <Field
                                                    name="CIS poruka"
                                                    value={
                                                        receipt.cisErrorMessage
                                                    }
                                                />
                                            )}
                                            {receipt.cisReference && (
                                                <Field
                                                    name="CIS referenca"
                                                    value={receipt.cisReference}
                                                />
                                            )}
                                        </FieldSet>
                                    </Stack>
                                </CardContent>
                            </Card>

                            {/* Business Information */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>
                                        Podaci o poslovnom subjektu
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <Stack spacing={4}>
                                        <FieldSet>
                                            <Field
                                                name="Naziv tvrtke"
                                                value={
                                                    receipt.businessName || '-'
                                                }
                                            />
                                            <Field
                                                name="OIB"
                                                value={
                                                    receipt.businessPin || '-'
                                                }
                                                mono
                                            />
                                            <Field
                                                name="Adresa"
                                                value={
                                                    receipt.businessAddress ||
                                                    '-'
                                                }
                                            />
                                        </FieldSet>
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Stack>

                        <Stack spacing={4} className="flex-1">
                            {/* Amount Summary */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Iznosi</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <Stack spacing={2}>
                                        <Row justifyContent="space-between">
                                            <Typography level="body2">
                                                Osnovica
                                            </Typography>
                                            <Typography>
                                                {receipt.subtotal}
                                                {receipt.currency === 'eur'
                                                    ? ' €'
                                                    : receipt.currency}
                                            </Typography>
                                        </Row>
                                        <Row justifyContent="space-between">
                                            <Typography level="body2">
                                                PDV
                                            </Typography>
                                            <Typography>
                                                {receipt.taxAmount}
                                                {receipt.currency === 'eur'
                                                    ? ' €'
                                                    : receipt.currency}
                                            </Typography>
                                        </Row>
                                        <Row
                                            justifyContent="space-between"
                                            className="border-t pt-2"
                                        >
                                            <Typography semiBold>
                                                Ukupno
                                            </Typography>
                                            <Typography level="h3" semiBold>
                                                {receipt.totalAmount}
                                                {receipt.currency === 'eur'
                                                    ? ' €'
                                                    : receipt.currency}
                                            </Typography>
                                        </Row>
                                    </Stack>
                                </CardContent>
                            </Card>

                            {/* Related Links */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Povezano</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <Stack spacing={2}>
                                        <Row spacing={4}>
                                            <Typography
                                                level="body2"
                                                className="w-20"
                                            >
                                                Ponuda:
                                            </Typography>
                                            {typeof receipt.invoiceId ===
                                            'number' ? (
                                                <Link
                                                    href={listHref(
                                                        KnownPages.Invoice(
                                                            receipt.invoiceId,
                                                        ),
                                                        detailParams ?? {},
                                                    )}
                                                >
                                                    {receipt.invoice
                                                        ?.invoiceNumber ||
                                                        `#${receipt.invoiceId}`}
                                                </Link>
                                            ) : (
                                                <Typography level="body2">
                                                    Nema povezane ponude
                                                </Typography>
                                            )}
                                        </Row>
                                        {receipt.invoice?.transactionId && (
                                            <Row spacing={4}>
                                                <Typography
                                                    level="body2"
                                                    className="w-20"
                                                >
                                                    Transakcija:
                                                </Typography>
                                                <Link
                                                    href={listHref(
                                                        KnownPages.Transaction(
                                                            receipt.invoice
                                                                .transactionId,
                                                        ),
                                                        detailParams ?? {},
                                                    )}
                                                >
                                                    #
                                                    {
                                                        receipt.invoice
                                                            .transactionId
                                                    }
                                                </Link>
                                            </Row>
                                        )}
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Stack>
                    </Row>
                </EntityDetailsPropertiesLayout>
            </Stack>
        </EntityDetailsPropertiesProvider>
    );
}
