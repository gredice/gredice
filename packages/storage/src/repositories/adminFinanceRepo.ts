import 'server-only';
import {
    and,
    type Column,
    desc,
    eq,
    exists,
    gte,
    ilike,
    inArray,
    lte,
    notExists,
    or,
    sql,
} from 'drizzle-orm';
import {
    accounts,
    accountUsers,
    invoices,
    receipts,
    shoppingCartItems,
    shoppingCarts,
    transactions,
    users,
} from '../schema';
import { storage } from '../storage';

export type AdminFinanceKind =
    | 'shopping-carts'
    | 'transactions'
    | 'invoices'
    | 'receipts';

type FinanceFilters = {
    q: string;
    status: string;
    page: number;
    fromDate?: Date;
    toDate?: Date;
};

const pageSize = 30;

async function financeRows(
    kind: AdminFinanceKind,
    { q, status, fromDate, toDate, page }: FinanceFilters,
) {
    const db = storage();
    const offset = (page - 1) * pageSize;
    const pattern = `%${q.replace(/[\\_%]/g, '\\$&')}%`;
    const matchingStripeAccounts = db
        .select({ id: accounts.id })
        .from(accounts)
        .where(ilike(accounts.stripeCustomerId, pattern));
    const matchingAccounts = db
        .select({ id: accountUsers.accountId })
        .from(accountUsers)
        .innerJoin(users, eq(users.id, accountUsers.userId))
        .where(
            or(
                ilike(users.displayName, pattern),
                ilike(users.userName, pattern),
                ilike(users.id, pattern),
            ),
        );

    const numericReference = q.replace(
        /^(?:(?:košarica|kosarica|transakcija)\s+)?#?/iu,
        '',
    );
    function linkedReference() {
        if (kind === 'shopping-carts') return;
        if (kind === 'transactions') {
            const matchingOffers = db
                .select({ id: invoices.transactionId })
                .from(invoices)
                .where(
                    and(
                        eq(invoices.isDeleted, false),
                        or(
                            ilike(invoices.invoiceNumber, pattern),
                            ilike(invoices.billToName, pattern),
                            ilike(invoices.billToEmail, pattern),
                        ),
                    ),
                );
            return inArray(transactions.id, matchingOffers);
        }
        const matchingPayments = db
            .select({ id: transactions.id })
            .from(transactions)
            .where(
                and(
                    eq(transactions.isDeleted, false),
                    or(
                        ilike(transactions.stripePaymentId, pattern),
                        eq(sql`${transactions.id}::text`, numericReference),
                    ),
                ),
            );
        const paymentMatch = inArray(invoices.transactionId, matchingPayments);
        if (kind === 'receipts') return paymentMatch;
        const matchingReceipts = db
            .select({ id: receipts.invoiceId })
            .from(receipts)
            .where(
                and(
                    eq(receipts.isDeleted, false),
                    ilike(receipts.yearReceiptNumber, pattern),
                ),
            );
        return or(paymentMatch, inArray(invoices.id, matchingReceipts));
    }

    function filters(
        table:
            | typeof shoppingCarts
            | typeof transactions
            | typeof invoices
            | typeof receipts,
        date:
            | typeof shoppingCarts.updatedAt
            | typeof transactions.createdAt
            | typeof invoices.issueDate
            | typeof receipts.issuedAt,
        account:
            | typeof shoppingCarts.accountId
            | typeof transactions.accountId
            | typeof invoices.accountId,
        ...references: Column[]
    ) {
        return and(
            eq(table.isDeleted, false),
            fromDate ? gte(date, fromDate) : undefined,
            toDate ? lte(date, toDate) : undefined,
            q
                ? or(
                      eq(sql`${table.id}::text`, numericReference),
                      ilike(account, pattern),
                      inArray(account, matchingAccounts),
                      inArray(account, matchingStripeAccounts),
                      linkedReference(),
                      ...references.map((reference) =>
                          ilike(reference, pattern),
                      ),
                  )
                : undefined,
        );
    }

    switch (kind) {
        case 'shopping-carts': {
            const carts = await db
                .select({
                    id: shoppingCarts.id,
                    accountId: shoppingCarts.accountId,
                    date: shoppingCarts.updatedAt,
                    status: shoppingCarts.status,
                })
                .from(shoppingCarts)
                .where(
                    and(
                        filters(
                            shoppingCarts,
                            shoppingCarts.updatedAt,
                            shoppingCarts.accountId,
                        ),
                        status ? eq(shoppingCarts.status, status) : undefined,
                    ),
                )
                .orderBy(desc(shoppingCarts.updatedAt), desc(shoppingCarts.id))
                .limit(pageSize + 1)
                .offset(offset);
            const items = carts.length
                ? await db
                      .select({
                          cartId: shoppingCartItems.cartId,
                          entityTypeName: shoppingCartItems.entityTypeName,
                          entityId: shoppingCartItems.entityId,
                          amount: shoppingCartItems.amount,
                          currency: shoppingCartItems.currency,
                      })
                      .from(shoppingCartItems)
                      .where(
                          and(
                              eq(shoppingCartItems.isDeleted, false),
                              inArray(
                                  shoppingCartItems.cartId,
                                  carts.map((row) => row.id),
                              ),
                          ),
                      )
                : [];
            return carts.map((row) => ({
                ...row,
                kind: 'shopping-carts' as const,
                items: items.filter((item) => item.cartId === row.id),
            }));
        }
        case 'transactions': {
            const offers = db
                .select({ id: invoices.id })
                .from(invoices)
                .where(
                    and(
                        eq(invoices.transactionId, transactions.id),
                        eq(invoices.isDeleted, false),
                    ),
                );
            const payments = await db
                .select({
                    id: transactions.id,
                    accountId: transactions.accountId,
                    date: transactions.createdAt,
                    status: transactions.status,
                    stripePaymentId: transactions.stripePaymentId,
                    amount: transactions.amount,
                    currency: transactions.currency,
                })
                .from(transactions)
                .where(
                    and(
                        filters(
                            transactions,
                            transactions.createdAt,
                            transactions.accountId,
                            transactions.stripePaymentId,
                        ),
                        status === 'without-invoice'
                            ? notExists(offers)
                            : status === 'with-invoice'
                              ? exists(offers)
                              : status
                                ? eq(transactions.status, status)
                                : undefined,
                    ),
                )
                .orderBy(desc(transactions.createdAt), desc(transactions.id))
                .limit(pageSize + 1)
                .offset(offset);
            const documents = payments.length
                ? await db
                      .select({
                          id: invoices.id,
                          number: invoices.invoiceNumber,
                          transactionId: invoices.transactionId,
                      })
                      .from(invoices)
                      .where(
                          and(
                              eq(invoices.isDeleted, false),
                              inArray(
                                  invoices.transactionId,
                                  payments.map((row) => row.id),
                              ),
                          ),
                      )
                      .orderBy(desc(invoices.id))
                : [];
            return payments.map((row) => ({
                ...row,
                kind: 'transactions' as const,
                offers: documents.filter((doc) => doc.transactionId === row.id),
            }));
        }
        case 'invoices': {
            // Match the sent-offer grace period on the offer detail screen.
            const statusValue = sql<string>`case when ${invoices.status} = 'sent' and ${invoices.paidDate} is null and ${invoices.dueDate} + interval '1 day' <= (now() at time zone 'UTC') then 'overdue' else ${invoices.status} end`;
            const offers = await db
                .select({
                    id: invoices.id,
                    accountId: invoices.accountId,
                    date: invoices.issueDate,
                    status: statusValue,
                    invoiceNumber: invoices.invoiceNumber,
                    transactionId: invoices.transactionId,
                    amount: invoices.totalAmount,
                    currency: invoices.currency,
                    billToName: invoices.billToName,
                    billToEmail: invoices.billToEmail,
                    dueDate: invoices.dueDate,
                })
                .from(invoices)
                .where(
                    and(
                        filters(
                            invoices,
                            invoices.issueDate,
                            invoices.accountId,
                            invoices.invoiceNumber,
                            invoices.billToName,
                            invoices.billToEmail,
                        ),
                        status ? eq(statusValue, status) : undefined,
                    ),
                )
                .orderBy(desc(invoices.issueDate), desc(invoices.id))
                .limit(pageSize + 1)
                .offset(offset);
            const documents = offers.length
                ? await db
                      .select({
                          id: receipts.id,
                          number: receipts.yearReceiptNumber,
                          invoiceId: receipts.invoiceId,
                      })
                      .from(receipts)
                      .where(
                          and(
                              eq(receipts.isDeleted, false),
                              inArray(
                                  receipts.invoiceId,
                                  offers.map((row) => row.id),
                              ),
                          ),
                      )
                      .orderBy(desc(receipts.id))
                : [];
            return offers.map((row) => ({
                ...row,
                kind: 'invoices' as const,
                receipts: documents.filter((doc) => doc.invoiceId === row.id),
            }));
        }
        case 'receipts': {
            const rows = await db
                .select({
                    id: receipts.id,
                    accountId: invoices.accountId,
                    date: receipts.issuedAt,
                    status: receipts.cisStatus,
                    receiptNumber: receipts.yearReceiptNumber,
                    invoiceId: invoices.id,
                    invoiceNumber: invoices.invoiceNumber,
                    amount: receipts.totalAmount,
                    currency: receipts.currency,
                })
                .from(receipts)
                .leftJoin(
                    invoices,
                    and(
                        eq(invoices.id, receipts.invoiceId),
                        eq(invoices.isDeleted, false),
                    ),
                )
                .where(
                    and(
                        filters(
                            receipts,
                            receipts.issuedAt,
                            invoices.accountId,
                            receipts.yearReceiptNumber,
                            receipts.receiptNumber,
                            receipts.paymentReference,
                            receipts.jir,
                            receipts.customerName,
                            invoices.invoiceNumber,
                            invoices.billToName,
                            invoices.billToEmail,
                        ),
                        status ? eq(receipts.cisStatus, status) : undefined,
                    ),
                )
                .orderBy(desc(receipts.issuedAt), desc(receipts.id))
                .limit(pageSize + 1)
                .offset(offset);
            return rows.map((row) => ({ ...row, kind: 'receipts' as const }));
        }
    }
}

export async function getAdminFinancePage(
    kind: AdminFinanceKind,
    filters: FinanceFilters,
) {
    const rows = await financeRows(kind, filters);
    return { items: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}
