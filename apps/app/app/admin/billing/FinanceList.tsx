import {
    type AdminFinanceKind,
    getAccountDisplayUsers,
    getAdminFinancePage,
    getEntitiesFormatted,
} from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Stack } from '@gredice/ui/Stack';
import Link from 'next/link';
import { ListPager } from '../../../components/admin/ListPager';
import { ListSearch } from '../../../components/admin/ListSearch';
import {
    TableFilter,
    TIME_FILTER_OPTIONS,
} from '../../../components/shared/filters';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import type { EntityStandardized } from '../../../lib/@types/EntityStandardized';
import { type ListSearchParams, listHref } from '../../../lib/utils/listQuery';
import { getTimeFilterRange } from '../../../lib/utils/timeFilters';
import { KnownPages } from '../../../src/KnownPages';
import { ReceiptCertificateCheck } from '../receipts/ReceiptCertificateCheck';
import { cartUnitPrice } from '../shopping-carts/cartPrice';
import { financeLists, financeQuery, financeStatus } from './financeQuery';

type FinanceRow = Awaited<
    ReturnType<typeof getAdminFinancePage>
>['items'][number];

const columns =
    'min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-3 py-3 sm:px-4 @4xl:grid-cols-[1.4fr_1.2fr_1fr_0.8fr_1fr]';
const linkStyle = 'underline-offset-4 hover:text-primary hover:underline';

function formatAmount(amount: number, currency: string) {
    if (currency === 'inventory') return 'Ruksak';
    if (currency === 'sunflower') return `${amount.toLocaleString('hr-HR')} 🌻`;
    if (!/^[a-z]{3}$/i.test(currency))
        return `${amount.toLocaleString('hr-HR')} ${currency}`;
    return new Intl.NumberFormat('hr-HR', {
        style: 'currency',
        currency,
    }).format(amount);
}

// Cart rows store quantities, so estimate using the same current catalog prices as cart detail.
async function cartCatalog(rows: FinanceRow[]) {
    const types = new Set(
        rows.flatMap((row) =>
            row.kind === 'shopping-carts'
                ? row.items.map((item) => item.entityTypeName)
                : [],
        ),
    );
    const catalog = new Map<string, EntityStandardized>();
    await Promise.all(
        [...types].map(async (type) => {
            const entities =
                await getEntitiesFormatted<EntityStandardized>(type);
            for (const entity of entities ?? [])
                catalog.set(`${type}:${entity.id}`, entity);
        }),
    );
    return catalog;
}

function amountLabel(
    row: FinanceRow,
    catalog: Map<string, EntityStandardized>,
) {
    if (row.kind !== 'shopping-carts') {
        return formatAmount(
            row.kind === 'transactions' ? row.amount / 100 : Number(row.amount),
            row.currency,
        );
    }
    const totals = new Map<string, number>();
    for (const item of row.items) {
        const price = cartUnitPrice(
            catalog.get(`${item.entityTypeName}:${item.entityId}`),
            item.currency,
        );
        if (price === undefined) return 'Cijena nepoznata';
        totals.set(
            item.currency,
            (totals.get(item.currency) ?? 0) + price * item.amount,
        );
    }
    return (
        [...totals]
            .map(([currency, value]) => formatAmount(value, currency))
            .join(' · ') || 'Prazna'
    );
}

function reference(row: FinanceRow) {
    switch (row.kind) {
        case 'shopping-carts':
            return {
                href: KnownPages.ShoppingCart(row.id),
                label: `Košarica #${row.id}`,
            };
        case 'transactions':
            return {
                href: KnownPages.Transaction(row.id),
                label: `Transakcija #${row.id}`,
            };
        case 'invoices':
            return {
                href: KnownPages.Invoice(row.id),
                label: row.invoiceNumber,
            };
        case 'receipts':
            return {
                href: KnownPages.Receipt(row.id),
                label: row.receiptNumber,
            };
    }
}

function reconciliationIssue(row: FinanceRow) {
    switch (row.kind) {
        case 'transactions':
            return row.status === 'completed' && !row.offers.length;
        case 'invoices':
            return row.status === 'paid' && !row.receipts.length;
        case 'receipts':
            return row.status === 'pending' || row.status === 'failed';
        default:
            return false;
    }
}

function Documents({
    row,
    params,
}: {
    row: FinanceRow;
    params: Record<string, string | number>;
}) {
    switch (row.kind) {
        case 'shopping-carts':
            return (
                <span>
                    Stavki: {row.items.length} · Količina:{' '}
                    {row.items.reduce((sum, item) => sum + item.amount, 0)}
                </span>
            );
        case 'transactions':
            return (
                <>
                    {row.stripePaymentId && (
                        <a
                            className={linkStyle}
                            href={KnownPages.StripePayment(row.stripePaymentId)}
                        >
                            {row.stripePaymentId}
                        </a>
                    )}
                    {row.offers.map((offer) => (
                        <Link
                            className={linkStyle}
                            key={offer.id}
                            href={listHref(
                                KnownPages.Invoice(offer.id),
                                params,
                            )}
                        >
                            Ponuda {offer.number}
                        </Link>
                    ))}
                </>
            );
        case 'invoices':
            return (
                <>
                    {row.transactionId && (
                        <Link
                            className={linkStyle}
                            href={listHref(
                                KnownPages.Transaction(row.transactionId),
                                params,
                            )}
                        >
                            Transakcija #{row.transactionId}
                        </Link>
                    )}
                    {row.receipts.map((receipt) => (
                        <Link
                            className={linkStyle}
                            key={receipt.id}
                            href={listHref(
                                KnownPages.Receipt(receipt.id),
                                params,
                            )}
                        >
                            Račun {receipt.number}
                        </Link>
                    ))}
                </>
            );
        case 'receipts':
            return (
                row.invoiceId && (
                    <Link
                        className={linkStyle}
                        href={listHref(
                            KnownPages.Invoice(row.invoiceId),
                            params,
                        )}
                    >
                        Ponuda {row.invoiceNumber}
                    </Link>
                )
            );
    }
}

function AccountCell({
    row,
    member,
}: {
    row: FinanceRow;
    member?: { id: string; name: string };
}) {
    if (!row.accountId) return 'Bez korisničkog računa';
    const name =
        member?.name ||
        (row.kind === 'invoices' && row.billToName) ||
        row.accountId;
    return (
        <div className="flex min-w-0 flex-col gap-1">
            <Link
                className={linkStyle}
                href={KnownPages.Account(row.accountId)}
            >
                {name}
            </Link>
            {row.kind === 'shopping-carts' && member && (
                <Link
                    className={`${linkStyle} text-xs text-muted-foreground`}
                    href={KnownPages.User(member.id)}
                >
                    Korisnik
                </Link>
            )}
            {row.kind === 'invoices' && (
                <div className="text-xs text-muted-foreground">
                    {row.billToName && row.billToName !== name && (
                        <div>{row.billToName}</div>
                    )}
                    {row.billToEmail !== name && row.billToEmail}
                </div>
            )}
        </div>
    );
}

export async function FinanceList({
    kind,
    params,
}: {
    kind: AdminFinanceKind;
    params: ListSearchParams;
}) {
    const config = financeLists[kind];
    const query = financeQuery(params);
    const { items, hasNext } = await getAdminFinancePage(kind, {
        ...query,
        ...getTimeFilterRange(query.from),
    });
    const [members, catalog] = await Promise.all([
        getAccountDisplayUsers(
            items.flatMap((row) => (row.accountId ? [row.accountId] : [])),
        ),
        cartCatalog(items),
    ]);
    const detailParams = { ...query, list: kind };
    const filtered =
        query.q ||
        query.status ||
        (query.from && query.from !== 'all') ||
        query.page > 1;
    return (
        <Stack spacing={3}>
            <div className="flex flex-wrap items-center gap-2">
                <ListSearch placeholder="Referenca ili korisnički račun" />
                <TableFilter
                    filters={[
                        TIME_FILTER_OPTIONS,
                        {
                            key: 'status',
                            label:
                                kind === 'receipts' ? 'CIS status' : 'Status',
                            options: [
                                { value: '', label: 'Svi statusi' },
                                ...Object.entries(config.statuses).map(
                                    ([value, label]) => ({ value, label }),
                                ),
                            ],
                        },
                    ]}
                />
                <Chip size="sm">Prikazano: {items.length}</Chip>
            </div>
            {kind === 'receipts' && <ReceiptCertificateCheck />}
            <Card className="@container">
                <CardOverflow>
                    {!items.length ? (
                        <Stack spacing={2} className="items-center p-4">
                            <NoDataPlaceholder>
                                {filtered
                                    ? 'Nema rezultata za ovaj odabir.'
                                    : 'Nema podataka.'}
                            </NoDataPlaceholder>
                            {filtered && (
                                <Button
                                    size="sm"
                                    variant="outlined"
                                    href={listHref(config.path, {
                                        from: 'all',
                                    })}
                                >
                                    Prikaži sve
                                </Button>
                            )}
                        </Stack>
                    ) : (
                        <>
                            <div
                                aria-hidden
                                className={`${columns} hidden border-b bg-muted/40 text-xs font-medium text-muted-foreground @4xl:grid`}
                            >
                                <span>Referenca</span>
                                <span>Korisnički račun</span>
                                <span>{config.date}</span>
                                <span className="text-right">
                                    {kind === 'shopping-carts'
                                        ? 'Procjena'
                                        : 'Iznos'}
                                </span>
                                <span className="text-right">
                                    {kind === 'receipts'
                                        ? 'CIS status'
                                        : 'Status'}
                                </span>
                            </div>
                            <ul className="divide-y">
                                {items.map((row) => {
                                    const document = reference(row);
                                    const issue = reconciliationIssue(row);
                                    return (
                                        <li
                                            key={row.id}
                                            className={`grid ${columns} text-sm [overflow-wrap:anywhere] hover:bg-muted/40`}
                                        >
                                            <div className="contents @4xl:block @4xl:min-w-0">
                                                <div className="col-start-1 row-start-1 min-w-0">
                                                    <Link
                                                        className={`${linkStyle} font-semibold`}
                                                        href={listHref(
                                                            document.href,
                                                            detailParams,
                                                        )}
                                                    >
                                                        {document.label}
                                                    </Link>
                                                </div>
                                                <div className="col-span-2 row-start-4 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground empty:hidden @4xl:mt-1 @4xl:flex-col">
                                                    <Documents
                                                        row={row}
                                                        params={detailParams}
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-start-1 row-start-2 min-w-0 @4xl:col-start-2 @4xl:row-start-1">
                                                <span className="block text-xs text-muted-foreground @4xl:sr-only">
                                                    Korisnički račun
                                                </span>
                                                <AccountCell
                                                    row={row}
                                                    member={
                                                        row.accountId
                                                            ? members.get(
                                                                  row.accountId,
                                                              )
                                                            : undefined
                                                    }
                                                />
                                            </div>
                                            <div className="col-start-1 row-start-3 min-w-0 text-xs text-muted-foreground @4xl:col-start-3 @4xl:row-start-1">
                                                <span className="@4xl:sr-only">
                                                    {config.date}{' '}
                                                </span>
                                                <LocalDateTime>
                                                    {row.date}
                                                </LocalDateTime>
                                                {row.kind === 'invoices' && (
                                                    <div>
                                                        Dospijeće{' '}
                                                        <LocalDateTime
                                                            time={false}
                                                        >
                                                            {row.dueDate}
                                                        </LocalDateTime>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="col-start-2 row-start-1 max-w-36 text-right font-semibold tabular-nums @4xl:col-start-4">
                                                <span className="block text-xs font-normal text-muted-foreground @4xl:sr-only">
                                                    {kind === 'shopping-carts'
                                                        ? 'Procjena'
                                                        : 'Iznos'}
                                                </span>
                                                {amountLabel(row, catalog)}
                                            </div>
                                            <div className="col-start-2 row-span-2 row-start-2 flex min-w-0 flex-col items-end gap-1 @4xl:col-start-5 @4xl:row-span-1 @4xl:row-start-1">
                                                <span className="text-xs text-muted-foreground @4xl:sr-only">
                                                    {kind === 'receipts'
                                                        ? 'CIS status'
                                                        : 'Status'}
                                                </span>
                                                <Chip
                                                    size="sm"
                                                    color={
                                                        [
                                                            'completed',
                                                            'paid',
                                                            'confirmed',
                                                        ].includes(row.status)
                                                            ? 'success'
                                                            : 'neutral'
                                                    }
                                                >
                                                    {financeStatus(
                                                        kind,
                                                        row.status,
                                                    )}
                                                </Chip>
                                                {row.kind === 'transactions' &&
                                                    row.stripePaymentId.startsWith(
                                                        'cs_test_',
                                                    ) && (
                                                        <Chip
                                                            size="sm"
                                                            color="neutral"
                                                        >
                                                            Test
                                                        </Chip>
                                                    )}
                                                {row.kind === 'transactions' &&
                                                    !row.offers.length && (
                                                        <Chip
                                                            size="sm"
                                                            color="neutral"
                                                        >
                                                            Bez ponude
                                                        </Chip>
                                                    )}
                                                {row.kind === 'receipts' &&
                                                    !row.invoiceId && (
                                                        <Chip
                                                            size="sm"
                                                            color="neutral"
                                                        >
                                                            Bez ponude
                                                        </Chip>
                                                    )}
                                                {issue && (
                                                    <Chip
                                                        href={listHref(
                                                            KnownPages.BillingReconciliation,
                                                            {
                                                                ...detailParams,
                                                                kind,
                                                                focus: row.id,
                                                            },
                                                        )}
                                                        size="sm"
                                                        color="warning"
                                                    >
                                                        Usklađivanje
                                                    </Chip>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}
                    <ListPager
                        path={config.path}
                        query={query}
                        hasNext={hasNext}
                    />
                </CardOverflow>
            </Card>
        </Stack>
    );
}
