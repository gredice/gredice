import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    feedbacks,
    getAccountDisplayNames,
    getAccountDisplayUsers,
    getAdminFeedbackPage,
    getAdminFinancePage,
    getBillingReconciliationIssues,
    invoices,
    receipts,
    shoppingCartItems,
    shoppingCarts,
    transactions,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('finance search and date boundaries apply before paging, with stable order and live document links', async (context) => {
    const db = createTestDb();
    const accountId = randomUUID();
    await db.insert(accounts).values({ id: accountId });
    const userId = randomUUID();
    const username = `${userId}@example.test`;
    context.after(async () => {
        await db
            .delete(receipts)
            .where(eq(receipts.yearReceiptNumber, `2026-${userId}`));
        await db.delete(invoices).where(eq(invoices.accountId, accountId));
        await db
            .delete(transactions)
            .where(eq(transactions.accountId, accountId));
        await db
            .delete(shoppingCartItems)
            .where(
                eq(
                    shoppingCartItems.cartId,
                    db
                        .select({ id: shoppingCarts.id })
                        .from(shoppingCarts)
                        .where(eq(shoppingCarts.accountId, accountId)),
                ),
            );
        await db
            .delete(shoppingCarts)
            .where(eq(shoppingCarts.accountId, accountId));
        await db
            .delete(accountUsers)
            .where(eq(accountUsers.accountId, accountId));
        await db.delete(users).where(eq(users.id, userId));
        await db.delete(accounts).where(eq(accounts.id, accountId));
    });
    const date = new Date('2026-03-03T11:00:00Z');
    await db.insert(users).values({
        id: userId,
        userName: username,
        role: 'user',
        displayName: `Name_%${userId}`,
    });
    await db.insert(accountUsers).values({ accountId, userId });
    const primary = await getAccountDisplayUsers([accountId]);
    assert.deepEqual(primary.get(accountId), {
        id: userId,
        name: `Name_%${userId}`,
    });
    assert.equal(
        (await getAccountDisplayNames([accountId])).get(accountId),
        primary.get(accountId)?.name,
    );
    const rows = await db
        .insert(transactions)
        .values(
            Array.from({ length: 33 }, (_, index) => ({
                accountId,
                status: 'completed',
                createdAt:
                    index === 32 ? new Date('2026-03-04T11:00:00Z') : date,
                isDeleted: index === 31,
                amount: 1234,
                currency: 'eur',
                stripePaymentId: `pi_${userId}_${index}`,
            })),
        )
        .returning();
    const filters = {
        q: username.toUpperCase(),
        fromDate: date,
        toDate: date,
        status: 'completed',
        page: 1,
    };
    const first = await getAdminFinancePage('transactions', filters);
    assert.equal(first.hasNext, true);
    assert.deepEqual(
        first.items.map((item) => item.id),
        rows
            .slice(1, 31)
            .reverse()
            .map((row) => row.id),
    );
    const last = await getAdminFinancePage('transactions', {
        ...filters,
        page: 2,
    });
    assert.equal(last.hasNext, false);
    assert.deepEqual(
        last.items.map((item) => item.id),
        [rows[0].id],
    );
    const [offer] = await db
        .insert(invoices)
        .values({
            accountId,
            transactionId: rows[0].id,
            invoiceNumber: `offer-${userId}`,
            billToEmail: username,
            issueDate: date,
            dueDate: date,
            subtotal: '12.34',
            totalAmount: '12.34',
            status: 'paid',
        })
        .returning();
    const [receipt] = await db
        .insert(receipts)
        .values({
            invoiceId: offer.id,
            yearReceiptNumber: `2026-${userId}`,
            receiptNumber: '1',
            issuedAt: date,
            subtotal: '12.34',
            totalAmount: '12.34',
            taxAmount: '0',
            currency: 'eur',
            paymentMethod: 'card',
            cisStatus: 'confirmed',
        })
        .returning();
    const all = await getAdminFinancePage('transactions', {
        q: accountId,
        status: '',
        page: 1,
    });
    assert.equal(all.items[0].id, rows[32].id);
    const outsideRange = await Promise.all(
        (['transactions', 'invoices', 'receipts'] as const).map((kind) => {
            return getAdminFinancePage(kind, {
                q: accountId,
                status: '',
                toDate: new Date(date.getTime() - 1),
                page: 1,
            });
        }),
    );
    assert.ok(outsideRange.every((page) => !page.items.length));
    const pinned = await getBillingReconciliationIssues({
        limit: 1,
        focus: { kind: 'transactions', id: rows[1].id },
    });
    assert.equal(pinned.transactionsWithoutInvoices[0].id, rows[1].id);
    for (const [kind, q, id] of [
        ['transactions', offer.invoiceNumber, rows[0].id],
        ['transactions', `Transakcija #${rows[0].id}`, rows[0].id],
        ['invoices', receipt.yearReceiptNumber, offer.id],
        ['invoices', rows[0].stripePaymentId, offer.id],
        ['receipts', rows[0].stripePaymentId, receipt.id],
    ] as const) {
        const match = await getAdminFinancePage(kind, {
            ...filters,
            q,
            status: '',
        });
        assert.deepEqual(
            match.items.map((item) => item.id),
            [id],
        );
    }
    const linked = await getAdminFinancePage('transactions', {
        ...filters,
        q: rows[0].stripePaymentId,
        status: 'with-invoice',
    });
    assert.equal(linked.items.length, 1);
    const payment = linked.items[0];
    assert.equal(payment.kind, 'transactions');
    assert.equal(payment.offers[0].id, offer.id);
    assert.equal(
        (
            await getAdminFinancePage('transactions', {
                ...filters,
                q: accountId,
                status: 'without-invoice',
            })
        ).hasNext,
        false,
    );
    const doc = (
        await getAdminFinancePage('invoices', {
            ...filters,
            q: offer.invoiceNumber,
            status: 'paid',
        })
    ).items[0];
    assert.equal(doc.kind, 'invoices');
    assert.equal(doc.receipts[0].id, receipt.id);
    const fiscal = (
        await getAdminFinancePage('receipts', {
            ...filters,
            q: `Name_%${userId}`,
            status: 'confirmed',
        })
    ).items[0];
    assert.equal(fiscal.kind, 'receipts');
    assert.equal(fiscal.invoiceId, offer.id);
    const [cart] = await db
        .insert(shoppingCarts)
        .values({ accountId, updatedAt: date })
        .returning();
    await db.insert(shoppingCartItems).values(
        [false, true].map((isDeleted) => ({
            cartId: cart.id,
            entityId: '7',
            entityTypeName: 'plantSort',
            amount: 3,
            isDeleted,
        })),
    );
    const basket = (
        await getAdminFinancePage('shopping-carts', {
            ...filters,
            q: `#${cart.id}`,
            status: 'new',
        })
    ).items[0];
    assert.equal(basket.kind, 'shopping-carts');
    assert.equal(basket.items[0].amount, 3);
    assert.equal(basket.items.length, 1);
});

test('feedback combines score and topic and lists unscored comments newest first', async (context) => {
    const db = createTestDb();
    const topic = randomUUID();
    context.after(async () => {
        await db.delete(feedbacks).where(eq(feedbacks.topic, topic));
    });
    await db.insert(feedbacks).values(
        ['-1', '0', '', null].map((score, index) => ({
            id: randomUUID(),
            topic,
            score,
            comment: String(index),
            createdAt: new Date(2026, 1, index + 1),
        })),
    );
    const low = await getAdminFeedbackPage({ topic, score: '-1', page: 1 });
    assert.equal(low.items.length, 1);
    assert.equal(low.items[0].comment, '0');
    assert.ok(low.scores.includes('0'));
    assert.ok(low.topics.includes(topic));
    const neutral = await getAdminFeedbackPage({ topic, score: '0', page: 1 });
    assert.deepEqual(
        neutral.items.map((item) => item.comment),
        ['1'],
    );
    assert.deepEqual(
        (
            await getAdminFeedbackPage({ topic, score: 'unrated', page: 1 })
        ).items.map((item) => item.comment),
        ['3', '2'],
    );
});
