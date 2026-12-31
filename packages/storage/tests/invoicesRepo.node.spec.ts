import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { inspect } from 'node:util';
import {
    addInvoiceItem,
    calculateInvoiceTotals,
    canCancelInvoice,
    cancelInvoice,
    canDeleteInvoice,
    canEditInvoice,
    changeInvoiceStatus,
    createInvoice,
    createReceiptFromInvoice,
    createTransaction,
    deleteInvoice,
    ensureInvoiceForTransaction,
    ensureReceiptForInvoice,
    getAccountBillingInvoice,
    getAccountBillingInvoices,
    getAccountBillingReceipt,
    getAllInvoices,
    getEvents,
    getInvoice,
    getInvoiceByNumber,
    getInvoiceItems,
    getInvoices,
    getInvoicesByStatus,
    getOverdueInvoices,
    getReceipt,
    getReceiptByInvoice,
    getReceiptByNumber,
    getReceiptsByStatus,
    type InsertInvoice,
    type InsertInvoiceItem,
    type InsertTransaction,
    isOverdue,
    isValidStatusTransition,
    knownEventTypes,
    markInvoiceAsPaid,
    type ReceiptCreationData,
    receipts,
    softDeleteInvoice,
    softDeleteReceipt,
    storage,
    updateInvoice,
    updateInvoiceItem,
    updateInvoiceWithItems,
    updateReceiptFiscalization,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestAccount } from './helpers/testHelpers';
import { createTestDb } from './testDb';

const DAY_MS = 24 * 60 * 60 * 1000;

async function baseInvoice(transactionId?: number): Promise<InsertInvoice> {
    const accountId = await createTestAccount();
    const currentDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(currentDate.getDate() + 30); // 30 days from now

    return {
        accountId,
        transactionId,
        subtotal: '100.00',
        taxAmount: '8.00',
        totalAmount: '108.00',
        currency: 'usd',
        status: 'draft',
        issueDate: currentDate,
        dueDate,
        billToName: 'Test Customer',
        billToEmail: 'test@example.com',
        billToAddress: '123 Test St',
        billToCity: 'Test City',
        billToState: 'TS',
        billToZip: '12345',
        billToCountry: 'US',
        notes: 'Test invoice',
        terms: 'Net 30',
    };
}

function numberBefore(invoiceNumber: string) {
    return invoiceNumber.replace(/\d+$/, (digits) => `${Number(digits) - 1}`);
}

async function baseTransaction(): Promise<InsertTransaction> {
    return {
        accountId: await createTestAccount(),
        amount: 10800, // $108.00 in cents
        currency: 'usd',
        status: 'completed',
        stripePaymentId: `stripe-test-${Date.now()}`,
    };
}

async function baseInvoiceItem(invoiceId: number): Promise<InsertInvoiceItem> {
    return {
        invoiceId,
        description: 'Test Product',
        quantity: '2.00',
        unitPrice: '50.00',
        totalPrice: '100.00',
        entityId: 'prod-123',
        entityTypeName: 'plant',
    };
}

test('createInvoice and getInvoice', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);
    const invoice = await getInvoice(invoiceId);

    assert.ok(invoice);
    assert.strictEqual(invoice.id, invoiceId);
    assert.ok(
        Boolean(invoice.invoiceNumber),
        'Invoice number should be generated',
    );
    assert.strictEqual(invoice.totalAmount, invoiceData.totalAmount);
    assert.strictEqual(invoice.status, 'draft');
});

test('createInvoice tries again when its number was just taken', async (t) => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const first = await getInvoice(await createInvoice(invoiceData));
    assert.ok(first);
    const warn = t.mock.method(console, 'warn', () => {});

    // Both reads happen before somebody else stores the same number.
    const reads = [{ invoiceNumber: numberBefore(first.invoiceNumber) }];
    t.mock.method(
        storage().query.invoices,
        'findFirst',
        async () => reads.shift(),
        { times: 2 },
    );
    const second = await getInvoice(await createInvoice(invoiceData));

    assert.ok(second);
    assert.notEqual(second.invoiceNumber, first.invoiceNumber);
    assert.deepEqual(
        warn.mock.calls.map((call) => call.arguments),
        [['Retrying invoice creation, the number was taken', { attempt: 1 }]],
    );
});

test('createInvoice tries once when the number is not the problem', async (t) => {
    createTestDb();
    const warn = t.mock.method(console, 'warn', () => {});

    await assert.rejects(
        createInvoice({ ...(await baseInvoice()), accountId: 'unknown' }),
        (error) => {
            assert.ok(error instanceof Error);
            assert.equal(
                error.message,
                'Failed to create invoice after 1 attempts',
            );
            assert.match(
                String(error.cause),
                /invoices_account_id_accounts_id_fk/,
            );
            assert.doesNotMatch(inspect(error), /Test Customer|example\.com/);
            return true;
        },
    );
    assert.equal(warn.mock.callCount(), 0);
});

test('createInvoice stores nothing when its lines fail', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();

    await assert.rejects(
        createInvoice(invoiceData, [
            {
                description: 'Berba',
                quantity: 'puno',
                unitPrice: '5.00',
                totalPrice: '5.00',
            },
        ]),
    );
    assert.deepEqual(await getInvoices(invoiceData.accountId ?? ''), []);
});

test('createInvoice with items', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    // Add items after creating the invoice
    await addInvoiceItem({
        invoiceId,
        description: 'Product 1',
        quantity: '1.00',
        unitPrice: '50.00',
        totalPrice: '50.00',
        entityId: 'prod-1',
        entityTypeName: 'plant',
    });

    await addInvoiceItem({
        invoiceId,
        description: 'Product 2',
        quantity: '1.00',
        unitPrice: '50.00',
        totalPrice: '50.00',
        entityId: 'prod-2',
        entityTypeName: 'plant',
    });

    const invoice = await getInvoice(invoiceId);

    assert.ok(invoice);
    assert.strictEqual(invoice.invoiceItems.length, 2);
    assert.strictEqual(invoice.invoiceItems[0].description, 'Product 1');
    assert.strictEqual(invoice.invoiceItems[1].description, 'Product 2');
});

test('createInvoice linked to transaction', async () => {
    createTestDb();
    const transactionData = await baseTransaction();
    const transactionId = await createTransaction(transactionData);

    const invoiceData = await baseInvoice(transactionId);
    const invoiceId = await createInvoice(invoiceData);

    const invoice = await getInvoice(invoiceId);
    assert.ok(invoice);
    assert.strictEqual(invoice.transactionId, transactionId);
    assert.ok(invoice.transaction);
    assert.strictEqual(invoice.transaction.id, transactionId);
});

test('getInvoiceByNumber', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);
    const invoiceById = await getInvoice(invoiceId);

    assert.ok(invoiceById);
    const invoice = await getInvoiceByNumber(invoiceById.invoiceNumber);
    assert.ok(invoice);
    assert.strictEqual(invoice.id, invoiceId);
    assert.strictEqual(invoice.invoiceNumber, invoiceById.invoiceNumber);
});

test('getInvoices returns invoices for account', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const invoices = await getInvoices(invoiceData.accountId);
    assert.ok(Array.isArray(invoices));
    assert.ok(invoices.some((inv) => inv.id === invoiceId));
});

test('getAllInvoices returns all invoices', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const invoices = await getAllInvoices();
    assert.ok(Array.isArray(invoices));
    assert.ok(invoices.some((inv) => inv.id === invoiceId));
});

test('getInvoicesByTransaction', async () => {
    createTestDb();
    const transactionData = await baseTransaction();
    const transactionId = await createTransaction(transactionData);

    const invoiceData = await baseInvoice(transactionId);
    const invoiceId = await createInvoice(invoiceData);

    const invoices = await getAllInvoices({ transactionId });
    assert.ok(Array.isArray(invoices));
    assert.strictEqual(invoices.length, 1);
    assert.strictEqual(invoices[0].id, invoiceId);
});

test('ensureInvoiceForTransaction creates a paid invoice from trusted transaction data', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const transactionId = await createTransaction({
        accountId,
        amount: 2500,
        currency: 'eur',
        status: 'completed',
        stripePaymentId: randomUUID(),
    });

    const result = await ensureInvoiceForTransaction({
        transactionId,
        billingSnapshot: {
            billToEmail: 'kupac@example.com',
            billToName: 'Kupac Gredice',
        },
        items: [
            {
                description: 'Sadnja u vrtu',
                quantity: 2,
                unitPriceCents: 1250,
                totalPriceCents: 2500,
                entityId: '42',
                entityTypeName: 'operation',
            },
        ],
    });

    assert.equal(result.status, 'created');
    assert.ok('invoiceId' in result);
    const invoice = await getInvoice(result.invoiceId);
    assert.ok(invoice);
    assert.equal(invoice.accountId, accountId);
    assert.equal(invoice.transactionId, transactionId);
    assert.equal(invoice.status, 'paid');
    assert.equal(invoice.totalAmount, '25.00');
    assert.equal(invoice.billToEmail, 'kupac@example.com');
    assert.equal(invoice.invoiceItems.length, 1);
    assert.equal(invoice.invoiceItems[0]?.description, 'Sadnja u vrtu');
    assert.equal(Number(invoice.invoiceItems[0]?.quantity), 2);
});

test('ensureInvoiceForTransaction returns existing invoice on repeated calls', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const transactionId = await createTransaction({
        accountId,
        amount: 1500,
        currency: 'eur',
        status: 'completed',
        stripePaymentId: randomUUID(),
    });
    const input = {
        transactionId,
        billingSnapshot: {
            billToEmail: 'kupac@example.com',
        },
        items: [
            {
                description: 'Narudžba',
                unitPriceCents: 1500,
                totalPriceCents: 1500,
            },
        ],
    };

    const first = await ensureInvoiceForTransaction(input);
    const second = await ensureInvoiceForTransaction(input);

    assert.equal(first.status, 'created');
    assert.equal(second.status, 'existing');
    assert.ok('invoiceId' in first);
    assert.ok('invoiceId' in second);
    assert.equal(second.invoiceId, first.invoiceId);
    assert.equal((await getAllInvoices({ transactionId })).length, 1);
});

for (const { moment, isStored, status } of [
    {
        moment: 'before the offer is stored',
        isStored: false,
        status: 'created',
    },
    {
        moment: 'after it, before the answer',
        isStored: true,
        status: 'existing',
    },
]) {
    test(`ensureInvoiceForTransaction gives one offer when the connection drops ${moment}`, async (t) => {
        createTestDb();
        const transactionId = await createTransaction({
            accountId: await createTestAccount(),
            amount: 1500,
            currency: 'eur',
            status: 'completed',
            stripePaymentId: randomUUID(),
        });
        const warn = t.mock.method(console, 'warn', () => {});
        const client = storage();
        const transaction = client.transaction.bind(client);
        // What the driver gives for a dropped connection. It has no code.
        const lost = new Error('Connection terminated unexpectedly');
        let drops = 1;
        t.mock.method(
            client,
            'transaction',
            async (...[run, config]: Parameters<typeof transaction>) => {
                // Only storing an offer answers with a number, its id.
                const isDropped = (answer: unknown) =>
                    typeof answer === 'number' && drops-- > 0;
                const answer = await transaction(async (tx) => {
                    const result = await run(tx);
                    if (!isStored && isDropped(result)) {
                        throw lost;
                    }
                    return result;
                }, config);
                if (isStored && isDropped(answer)) {
                    throw lost;
                }
                return answer;
            },
        );

        const result = await ensureInvoiceForTransaction({
            transactionId,
            billingSnapshot: { billToEmail: 'kupac@example.com' },
            items: [
                {
                    description: 'Narudžba',
                    unitPriceCents: 1500,
                    totalPriceCents: 1500,
                },
            ],
        });

        assert.equal(result.status, status);
        const stored = await getAllInvoices({ transactionId });
        assert.equal(stored.length, 1);
        assert.ok('invoiceId' in result && stored[0]);
        assert.equal(result.invoiceId, stored[0].id);
        assert.equal((await getInvoiceItems(stored[0].id)).length, 1);
        assert.deepEqual(
            warn.mock.calls.map((call) => call.arguments),
            [
                [
                    'Retrying the invoice of a paid transaction',
                    {
                        transactionId,
                        error: { kind: 'error', code: undefined },
                    },
                ],
            ],
        );
    });
}

test('ensureReceiptForInvoice creates one receipt for repeated paid invoice calls', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    invoiceData.status = 'paid';
    invoiceData.paidDate = new Date('2026-07-05T10:00:00.000Z');
    const invoiceId = await createInvoice(invoiceData);

    const first = await ensureReceiptForInvoice(invoiceId, {
        paymentMethod: 'card',
        paymentReference: 'cs_test_123',
        businessPin: '12345678901',
        businessName: 'Gredice d.o.o.',
        businessAddress: 'Zagreb',
    });
    const second = await ensureReceiptForInvoice(invoiceId, {
        paymentMethod: 'card',
        paymentReference: 'cs_test_123',
    });

    assert.equal(first.status, 'created');
    assert.equal(second.status, 'existing');
    assert.ok('receiptId' in first);
    assert.ok('receiptId' in second);
    assert.equal(second.receiptId, first.receiptId);
    const receipt = await getReceipt(first.receiptId);
    assert.ok(receipt);
    assert.equal(receipt.paymentReference, 'cs_test_123');
    assert.equal(receipt.customerName, invoiceData.billToName);
    assert.equal(
        receipt.issuedAt.toISOString(),
        invoiceData.paidDate.toISOString(),
    );
});

test('ensureReceiptForInvoice skips unpaid invoices', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const result = await ensureReceiptForInvoice(invoiceId, {
        paymentMethod: 'card',
    });

    assert.equal(result.status, 'skipped');
    assert.ok('reason' in result);
    assert.equal(result.reason, 'invoice_not_paid');
});

test('ensureInvoiceForTransaction ignores deleted invoice and creates a new active invoice', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const transactionId = await createTransaction({
        accountId,
        amount: 900,
        currency: 'eur',
        status: 'completed',
        stripePaymentId: randomUUID(),
    });
    const input = {
        transactionId,
        billingSnapshot: {
            billToEmail: 'kupac@example.com',
        },
        items: [
            {
                description: 'Narudžba',
                unitPriceCents: 900,
                totalPriceCents: 900,
            },
        ],
    };

    const first = await ensureInvoiceForTransaction(input);
    assert.ok('invoiceId' in first);
    await deleteInvoice(first.invoiceId);

    const second = await ensureInvoiceForTransaction(input);

    assert.equal(second.status, 'created');
    assert.ok('invoiceId' in second);
    assert.notEqual(second.invoiceId, first.invoiceId);
    const activeInvoices = await getAllInvoices({ transactionId });
    assert.equal(activeInvoices.length, 1);
    assert.equal(activeInvoices[0]?.id, second.invoiceId);
});

test('ensureInvoiceForTransaction skips missing and inconsistent source data', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const pendingTransactionId = await createTransaction({
        accountId,
        amount: 900,
        currency: 'eur',
        status: 'pending',
        stripePaymentId: randomUUID(),
    });
    const completedTransactionId = await createTransaction({
        accountId,
        amount: 900,
        currency: 'eur',
        status: 'completed',
        stripePaymentId: randomUUID(),
    });

    assert.deepEqual(
        await ensureInvoiceForTransaction({
            transactionId: pendingTransactionId,
            billingSnapshot: { billToEmail: 'kupac@example.com' },
            items: [
                {
                    description: 'Narudžba',
                    unitPriceCents: 900,
                    totalPriceCents: 900,
                },
            ],
        }),
        {
            status: 'skipped',
            reason: 'transaction_not_completed',
            message: `Transaction ${pendingTransactionId} is not completed.`,
        },
    );
    const missingItems = await ensureInvoiceForTransaction({
        transactionId: completedTransactionId,
        billingSnapshot: { billToEmail: 'kupac@example.com' },
        items: [],
    });
    const amountMismatch = await ensureInvoiceForTransaction({
        transactionId: completedTransactionId,
        billingSnapshot: { billToEmail: 'kupac@example.com' },
        items: [
            {
                description: 'Narudžba',
                unitPriceCents: 800,
                totalPriceCents: 800,
            },
        ],
    });

    assert.equal(missingItems.status, 'skipped');
    assert.equal(missingItems.reason, 'missing_items');
    assert.equal(amountMismatch.status, 'skipped');
    assert.equal(amountMismatch.reason, 'amount_mismatch');
});

test('account billing reads enforce invoice and receipt ownership', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const otherAccountId = await createTestAccount();
    const transactionId = await createTransaction({
        accountId,
        amount: 2500,
        currency: 'eur',
        status: 'completed',
        stripePaymentId: randomUUID(),
    });
    const otherTransactionId = await createTransaction({
        accountId: otherAccountId,
        amount: 1100,
        currency: 'eur',
        status: 'completed',
        stripePaymentId: randomUUID(),
    });

    const invoiceResult = await ensureInvoiceForTransaction({
        transactionId,
        billingSnapshot: { billToEmail: 'kupac@example.com' },
        items: [
            {
                description: 'Narudžba',
                unitPriceCents: 2500,
                totalPriceCents: 2500,
            },
        ],
    });
    const otherInvoiceResult = await ensureInvoiceForTransaction({
        transactionId: otherTransactionId,
        billingSnapshot: { billToEmail: 'drugi@example.com' },
        items: [
            {
                description: 'Druga narudžba',
                unitPriceCents: 1100,
                totalPriceCents: 1100,
            },
        ],
    });
    assert.ok('invoiceId' in invoiceResult);
    assert.ok('invoiceId' in otherInvoiceResult);
    const receiptId = await createReceiptFromInvoice(invoiceResult.invoiceId, {
        paymentMethod: 'card',
        paymentReference: 'cs_test',
    });

    const accountInvoices = await getAccountBillingInvoices(accountId);
    assert.equal(accountInvoices.length, 1);
    assert.equal(accountInvoices[0]?.id, invoiceResult.invoiceId);
    assert.equal(accountInvoices[0]?.receipt?.id, receiptId);
    assert.ok(
        await getAccountBillingInvoice(accountId, invoiceResult.invoiceId),
    );
    assert.equal(
        await getAccountBillingInvoice(accountId, otherInvoiceResult.invoiceId),
        undefined,
    );
    assert.ok(await getAccountBillingReceipt(accountId, receiptId));
    assert.equal(
        await getAccountBillingReceipt(otherAccountId, receiptId),
        undefined,
    );
});

test('getInvoicesByStatus', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const draftInvoices = await getInvoicesByStatus('draft');
    assert.ok(Array.isArray(draftInvoices));
    assert.ok(draftInvoices.some((inv) => inv.id === invoiceId));

    const paidInvoices = await getInvoicesByStatus('paid');
    assert.ok(Array.isArray(paidInvoices));
    assert.ok(!paidInvoices.some((inv) => inv.id === invoiceId));
});

test('updateInvoice status', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    await updateInvoice({
        id: invoiceId,
        status: 'sent',
    });

    const updatedInvoice = await getInvoice(invoiceId);
    assert.ok(updatedInvoice);
    assert.strictEqual(updatedInvoice.status, 'sent');
});

test('markInvoiceAsPaid', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const paidDate = new Date();
    const receiptData: ReceiptCreationData = {
        paymentMethod: 'card',
        paymentReference: 'stripe-payment-123',
        businessPin: '12345678901',
        businessName: 'Test Business',
        businessAddress: 'Test Address 123, Zagreb',
    };

    const receiptId = await markInvoiceAsPaid(invoiceId, receiptData, paidDate);

    const paidInvoice = await getInvoice(invoiceId);
    assert.ok(paidInvoice);
    assert.strictEqual(paidInvoice.status, 'paid');
    assert.ok(paidInvoice.paidDate);

    // Verify receipt was created
    const receipt = await getReceipt(receiptId);
    assert.ok(receipt);
    assert.strictEqual(receipt.invoiceId, invoiceId);
    assert.strictEqual(receipt.paymentMethod, 'card');
    assert.strictEqual(receipt.businessPin, '12345678901');
});

test('deleteInvoice (soft delete)', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    await deleteInvoice(invoiceId);

    const deletedInvoice = await getInvoice(invoiceId);
    assert.strictEqual(deletedInvoice, undefined);
});

test('invoice items operations', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    // Add item
    const itemData = await baseInvoiceItem(invoiceId);
    const itemId = await addInvoiceItem(itemData);

    // Get items
    const items = await getInvoiceItems(invoiceId);
    assert.ok(Array.isArray(items));
    assert.strictEqual(items.length, 1);
    assert.strictEqual(items[0].id, itemId);
    assert.strictEqual(items[0].description, 'Test Product');
});

async function offerWithLines() {
    const invoiceId = await createInvoice(await baseInvoice(), [
        {
            description: 'Salata',
            quantity: '1.00',
            unitPrice: '10.00',
            totalPrice: '10.00',
            entityId: 'sort-1',
            entityTypeName: 'plantSort',
        },
        {
            description: 'Zalijevanje',
            quantity: '2.00',
            unitPrice: '5.00',
            totalPrice: '10.00',
        },
        {
            description: 'Dostava',
            quantity: '1.00',
            unitPrice: '80.00',
            totalPrice: '80.00',
        },
    ]);
    const offer = await getInvoice(invoiceId);
    assert.ok(offer);
    return {
        invoiceId,
        lines: await getInvoiceItems(invoiceId),
        expectedUpdatedAt: offer.updatedAt,
    };
}

test('getInvoice keeps the lines in the order they were added', async () => {
    createTestDb();
    const { invoiceId, lines } = await offerWithLines();

    // Changing an indexed column makes Postgres store the line in a new place.
    await updateInvoiceItem({ id: lines[0].id, entityId: 'sort-2' });

    assert.deepEqual(
        (await getInvoice(invoiceId))?.invoiceItems.map(({ id }) => id),
        lines.map(({ id }) => id),
    );
});

test('updateInvoiceWithItems saves the lines, and the total is their sum', async () => {
    createTestDb();
    const { invoiceId, lines, expectedUpdatedAt } = await offerWithLines();
    const [salad, , delivery] = lines;

    const result = await updateInvoiceWithItems(
        { id: invoiceId, status: 'pending', notes: null },
        [
            {
                id: salad.id,
                description: ' Salata, zelena ',
                quantity: '3',
                unitPrice: '3.33',
            },
            { ...delivery, unitPrice: 1.005 },
            { description: 'Berba', quantity: 1, unitPrice: '0.1' },
        ],
        { expectedUpdatedAt, vatEnabled: true },
    );
    assert.deepEqual(result, { status: 'updated' });

    const saved = await getInvoice(invoiceId);
    const savedLines = await getInvoiceItems(invoiceId);
    assert.ok(saved);
    assert.deepEqual(
        savedLines.map((line) => [
            line.description,
            line.quantity,
            line.unitPrice,
            line.totalPrice,
            line.entityId,
            line.entityTypeName,
        ]),
        [
            ['Salata, zelena', '3.00', '3.33', '9.99', 'sort-1', 'plantSort'],
            ['Dostava', '1.00', '1.01', '1.01', null, null],
            ['Berba', '1.00', '0.10', '0.10', null, null],
        ],
    );
    assert.deepEqual(
        savedLines.slice(0, 2).map(({ id }) => id),
        [salad.id, delivery.id],
    );
    assert.equal(
        (await calculateInvoiceTotals(invoiceId)).subtotal,
        saved.subtotal,
    );
    assert.deepEqual(
        [saved.subtotal, saved.taxAmount, saved.totalAmount],
        ['11.10', '2.78', '13.88'],
    );
    assert.equal(saved.status, 'pending');
    assert.equal(saved.notes, null);
    assert.equal(saved.terms, 'Net 30');

    const events = await getEvents(knownEventTypes.invoices.update, [
        invoiceId.toString(),
    ]);
    assert.deepEqual(
        events.map(({ data }) => data),
        [{ status: 'pending' }],
    );
});

test('updateInvoiceWithItems changes nothing when it refuses the offer', async () => {
    createTestDb();
    const { invoiceId, lines, expectedUpdatedAt } = await offerWithLines();
    const other = await offerWithLines();
    const change = { id: invoiceId, status: 'draft', notes: 'Promjena' };
    const line = {
        id: lines[0].id,
        description: 'Salata',
        quantity: '1',
        unitPrice: '1',
    };
    const refusal = async (
        ...args: Parameters<typeof updateInvoiceWithItems>
    ) => {
        const before = [
            await getInvoice(invoiceId),
            await getInvoice(other.invoiceId),
        ];
        const result = await updateInvoiceWithItems(...args);
        assert.deepEqual(
            [await getInvoice(invoiceId), await getInvoice(other.invoiceId)],
            before,
        );
        return 'message' in result ? result.message : result.status;
    };
    const noVat = { expectedUpdatedAt, vatEnabled: false };

    assert.equal(
        await refusal(change, [{ ...line, unitPrice: '' }], noVat),
        'Stavka 1: upiši jediničnu cijenu.',
    );
    for (const items of [
        [{ ...line, id: other.lines[0].id }],
        [line, line],
        [line, { ...line, id: Number.NaN }],
    ]) {
        assert.match(await refusal(change, items, noVat), /^Stavke ove ponude/);
    }
    assert.match(
        await refusal({ ...change, status: 'paid' }, [line], noVat),
        /^Uređivati se mogu samo/,
    );

    await updateInvoice({ id: invoiceId, status: 'sent' });
    assert.match(
        await refusal(change, [line], noVat),
        /^Uređivati se mogu samo/,
    );

    await deleteInvoice(invoiceId);
    assert.equal(
        await refusal(change, [line], noVat),
        'Ponuda više ne postoji.',
    );
});

test('updateInvoiceWithItems refuses an offer that changed after it was opened', async () => {
    createTestDb();
    const { invoiceId, lines, expectedUpdatedAt } = await offerWithLines();
    const addNote = async (openedAt: Date) => {
        const before = await getInvoice(invoiceId);
        const result = await updateInvoiceWithItems(
            { id: invoiceId, status: 'draft', notes: 'Moja napomena' },
            lines,
            { expectedUpdatedAt: openedAt, vatEnabled: false },
        );
        assert.deepEqual(result, {
            status: 'refused',
            message:
                'Stavke ove ponude su se u međuvremenu promijenile. Osvježi stranicu i pokušaj ponovno.',
        });
        assert.deepEqual(await getInvoice(invoiceId), before);
    };

    // A colleague changes a price and adds a line in the meantime.
    const [salad, ...otherLines] = lines;
    assert.deepEqual(
        await updateInvoiceWithItems(
            { id: invoiceId },
            [
                { ...salad, unitPrice: '12' },
                ...otherLines,
                { description: 'Paprika', quantity: '2', unitPrice: '5' },
            ],
            { expectedUpdatedAt, vatEnabled: false },
        ),
        { status: 'updated' },
    );
    const changed = await getInvoice(invoiceId);
    assert.ok(changed);
    assert.equal(changed.totalAmount, '112.00');
    await addNote(expectedUpdatedAt);

    // The next step of the offer is a change too. The old page would undo it.
    await changeInvoiceStatus(invoiceId, 'pending');
    await addNote(changed.updatedAt);
});

test('updateInvoiceWithItems accepts one of two saves at the same moment', async (t) => {
    createTestDb();
    // A clock that stands still gives every write the same time.
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    const { invoiceId, lines, expectedUpdatedAt } = await offerWithLines();

    const results = await Promise.all(
        ['Prva', 'Druga'].map((notes) =>
            updateInvoiceWithItems({ id: invoiceId, notes }, lines, {
                expectedUpdatedAt,
                vatEnabled: false,
            }),
        ),
    );

    assert.deepEqual(results.map(({ status }) => status).sort(), [
        'refused',
        'updated',
    ]);
});

test('updateInvoiceWithItems keeps the old lines when a later step fails', async () => {
    createTestDb();
    const { invoiceId, expectedUpdatedAt } = await offerWithLines();
    const before = await getInvoice(invoiceId);

    await assert.rejects(
        updateInvoiceWithItems(
            { id: invoiceId, dueDate: new Date(Number.NaN) },
            [{ description: 'Berba', quantity: 1, unitPrice: 1 }],
            { expectedUpdatedAt, vatEnabled: false },
        ),
    );

    assert.deepEqual(await getInvoice(invoiceId), before);
});

test('calculateInvoiceTotals', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    // Add some items
    await addInvoiceItem({
        invoiceId,
        description: 'Item 1',
        quantity: '2.00',
        unitPrice: '25.00',
        totalPrice: '50.00',
    });

    await addInvoiceItem({
        invoiceId,
        description: 'Item 2',
        quantity: '1.00',
        unitPrice: '30.00',
        totalPrice: '30.00',
    });

    const totals = await calculateInvoiceTotals(invoiceId);
    assert.strictEqual(totals.subtotal, '80.00');
    assert.strictEqual(totals.itemCount, 2);
});

test('getOverdueInvoices applies the 24-hour due-day boundary', async () => {
    createTestDb();

    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * DAY_MS);
    const dueTodayUtc = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );

    const overdueInvoiceData = await baseInvoice();
    overdueInvoiceData.status = 'sent';
    overdueInvoiceData.dueDate = twoDaysAgo;

    const dueTodayInvoiceData = await baseInvoice();
    dueTodayInvoiceData.status = 'sent';
    dueTodayInvoiceData.dueDate = dueTodayUtc;

    const paidInvoiceData = await baseInvoice();
    paidInvoiceData.status = 'sent';
    paidInvoiceData.dueDate = twoDaysAgo;
    paidInvoiceData.paidDate = now;

    const overdueInvoiceId = await createInvoice(overdueInvoiceData);
    const dueTodayInvoiceId = await createInvoice(dueTodayInvoiceData);
    const paidInvoiceId = await createInvoice(paidInvoiceData);

    const overdueInvoices = await getOverdueInvoices();
    assert.ok(Array.isArray(overdueInvoices));
    assert.ok(overdueInvoices.some((inv) => inv.id === overdueInvoiceId));
    assert.ok(!overdueInvoices.some((inv) => inv.id === dueTodayInvoiceId));
    assert.ok(!overdueInvoices.some((inv) => inv.id === paidInvoiceId));
});

test('getReceiptByInvoice returns receipt for paid invoice', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const receiptData: ReceiptCreationData = {
        paymentMethod: 'cash',
        businessPin: '12345678901',
        businessName: 'Test Business',
    };

    const receiptId = await markInvoiceAsPaid(invoiceId, receiptData);

    const receipt = await getReceiptByInvoice(invoiceId);
    assert.ok(receipt);
    assert.strictEqual(receipt.id, receiptId);
    assert.strictEqual(receipt.invoiceId, invoiceId);
    assert.strictEqual(receipt.paymentMethod, 'cash');
});

test('getReceiptByNumber finds receipt by number', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const receiptData: ReceiptCreationData = {
        paymentMethod: 'bank_transfer',
        paymentReference: 'bank-ref-456',
        businessPin: '98765432109',
    };

    const receiptId = await markInvoiceAsPaid(invoiceId, receiptData);
    const receipt = await getReceipt(receiptId);

    assert.ok(receipt);
    const foundReceipt = await getReceiptByNumber(receipt.receiptNumber);
    assert.ok(foundReceipt);
    assert.strictEqual(foundReceipt.id, receiptId);
    assert.strictEqual(foundReceipt.paymentReference, 'bank-ref-456');
});

test('updateReceiptFiscalization updates Croatian fiscalization data', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const receiptData: ReceiptCreationData = {
        paymentMethod: 'card',
        businessPin: '12345678901',
        businessName: 'Croatian Business d.o.o.',
        businessAddress: 'Ilica 1, 10000 Zagreb',
        customerPin: '98765432109',
        customerName: 'Test Customer d.o.o.',
    };

    const receiptId = await markInvoiceAsPaid(invoiceId, receiptData);

    // Simulate fiscalization with Croatian tax authority
    const fiscalizationData = {
        jir: '12345678-1234-1234-1234-123456789012',
        zki: 'ab123456',
        cisStatus: 'confirmed' as const,
        cisReference: 'CIS-REF-789',
        cisTimestamp: new Date(),
    };

    await updateReceiptFiscalization(receiptId, fiscalizationData);

    const fiscalizedReceipt = await getReceipt(receiptId);
    assert.ok(fiscalizedReceipt);
    assert.strictEqual(
        fiscalizedReceipt.jir,
        '12345678-1234-1234-1234-123456789012',
    );
    assert.strictEqual(fiscalizedReceipt.zki, 'ab123456');
    assert.strictEqual(fiscalizedReceipt.cisStatus, 'confirmed');
    assert.strictEqual(fiscalizedReceipt.cisReference, 'CIS-REF-789');
    assert.strictEqual(fiscalizedReceipt.customerPin, '98765432109');
});

test('getReceiptsByStatus filters receipts by CIS status', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    const receiptData: ReceiptCreationData = {
        paymentMethod: 'card',
        businessPin: '12345678901',
    };

    const receiptId = await markInvoiceAsPaid(invoiceId, receiptData);

    // Initially should be pending
    const pendingReceipts = await getReceiptsByStatus('pending');
    assert.ok(Array.isArray(pendingReceipts));
    assert.ok(pendingReceipts.some((r) => r.id === receiptId));

    // Update to confirmed
    await updateReceiptFiscalization(receiptId, {
        cisStatus: 'confirmed',
        jir: '12345678-1234-1234-1234-123456789012',
    });

    const confirmedReceipts = await getReceiptsByStatus('confirmed');
    assert.ok(Array.isArray(confirmedReceipts));
    assert.ok(confirmedReceipts.some((r) => r.id === receiptId));
});

test('receipt contains all financial data from invoice', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    invoiceData.subtotal = '150.00';
    invoiceData.taxAmount = '15.00';
    invoiceData.totalAmount = '165.00';
    invoiceData.currency = 'eur';

    const invoiceId = await createInvoice(invoiceData);

    const receiptData: ReceiptCreationData = {
        paymentMethod: 'card',
        businessPin: '12345678901',
    };

    const receiptId = await markInvoiceAsPaid(invoiceId, receiptData);
    const receipt = await getReceipt(receiptId);

    assert.ok(receipt);
    assert.strictEqual(receipt.subtotal, '150.00');
    assert.strictEqual(receipt.taxAmount, '15.00');
    assert.strictEqual(receipt.totalAmount, '165.00');
    assert.strictEqual(receipt.currency, 'eur');
});

// New invoice status management tests
test('isValidStatusTransition validates status transitions', async () => {
    // Valid transitions
    assert.ok(isValidStatusTransition('draft', 'pending'));
    assert.ok(isValidStatusTransition('draft', 'cancelled'));
    assert.ok(isValidStatusTransition('pending', 'sent'));
    assert.ok(isValidStatusTransition('pending', 'cancelled'));
    assert.ok(isValidStatusTransition('sent', 'paid'));

    // Invalid transitions
    assert.ok(!isValidStatusTransition('paid', 'cancelled'));
    assert.ok(!isValidStatusTransition('paid', 'sent'));
    assert.ok(!isValidStatusTransition('cancelled', 'draft'));
    assert.ok(!isValidStatusTransition('sent', 'draft'));
});

test('canEditInvoice returns correct permissions', async () => {
    assert.ok(canEditInvoice('draft'));
    assert.ok(canEditInvoice('pending'));
    assert.ok(!canEditInvoice('sent'));
    assert.ok(!canEditInvoice('paid'));
    assert.ok(!canEditInvoice('cancelled'));
});

test('canDeleteInvoice returns correct permissions', async () => {
    assert.ok(canDeleteInvoice('draft'));
    assert.ok(canDeleteInvoice('pending'));
    assert.ok(!canDeleteInvoice('sent'));
    assert.ok(!canDeleteInvoice('paid'));
    assert.ok(!canDeleteInvoice('cancelled'));
});

test('canCancelInvoice returns correct permissions', async () => {
    assert.ok(canCancelInvoice('draft'));
    assert.ok(canCancelInvoice('pending'));
    assert.ok(canCancelInvoice('sent'));
    assert.ok(!canCancelInvoice('paid'));
    assert.ok(!canCancelInvoice('cancelled'));
});

test('isOverdue correctly identifies overdue invoices', async () => {
    const now = new Date();
    const pastDate = new Date(now.getTime() - 2 * DAY_MS);
    const dueTodayUtc = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const futureDate = new Date(now.getTime() + 5 * DAY_MS);

    // Overdue invoice (sent and due day fully passed)
    assert.ok(isOverdue({ status: 'sent', dueDate: pastDate }));

    // Not overdue - due date is today
    assert.ok(!isOverdue({ status: 'sent', dueDate: dueTodayUtc }));

    // Not overdue - future due date
    assert.ok(!isOverdue({ status: 'sent', dueDate: futureDate }));

    // Not overdue - paid invoice
    assert.ok(
        !isOverdue({ status: 'paid', dueDate: pastDate, paidDate: new Date() }),
    );

    // Not overdue - not sent yet
    assert.ok(!isOverdue({ status: 'draft', dueDate: pastDate }));
});

test('changeInvoiceStatus transitions statuses correctly', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    // Transition from draft to pending
    await changeInvoiceStatus(invoiceId, 'pending');
    let invoice = await getInvoice(invoiceId);
    assert.ok(invoice);
    assert.strictEqual(invoice.status, 'pending');

    // Transition from pending to sent
    await changeInvoiceStatus(invoiceId, 'sent');
    invoice = await getInvoice(invoiceId);
    assert.ok(invoice);
    assert.strictEqual(invoice.status, 'sent');
});

test('changeInvoiceStatus prevents invalid transitions', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    invoiceData.status = 'sent';
    const invoiceId = await createInvoice(invoiceData);

    // Try invalid transition from sent to draft
    await assert.rejects(
        () => changeInvoiceStatus(invoiceId, 'draft'),
        /Invalid status transition from sent to draft/,
    );
});

test('cancelInvoice cancels eligible invoices', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    invoiceData.status = 'pending';
    const invoiceId = await createInvoice(invoiceData);

    await cancelInvoice(invoiceId);

    const invoice = await getInvoice(invoiceId);
    assert.ok(invoice);
    assert.strictEqual(invoice.status, 'cancelled');
});

test('cancelInvoice prevents cancelling paid invoices', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    invoiceData.status = 'paid';
    const invoiceId = await createInvoice(invoiceData);

    await assert.rejects(
        () => cancelInvoice(invoiceId),
        /Cannot cancel invoice with status paid/,
    );
});

test('softDeleteInvoice deletes eligible invoices', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    const invoiceId = await createInvoice(invoiceData);

    await softDeleteInvoice(invoiceId);

    const invoice = await getInvoice(invoiceId);
    assert.strictEqual(invoice, undefined);
});

test('softDeleteInvoice prevents deleting sent/paid invoices', async () => {
    createTestDb();
    const invoiceData = await baseInvoice();
    invoiceData.status = 'sent';
    const invoiceId = await createInvoice(invoiceData);

    await assert.rejects(
        () => softDeleteInvoice(invoiceId),
        /Cannot delete invoice with status sent/,
    );
});

// Each numbering test has a year of its own, so its numbers start from one.
async function createPaidInvoiceWithReceipt(paidDate: Date) {
    const invoiceId = await createInvoice({
        ...(await baseInvoice()),
        status: 'paid',
        paidDate,
    });
    const receipt = await ensureReceiptForInvoice(invoiceId, {
        paymentMethod: 'card',
    });
    assert.ok('receiptId' in receipt);
    return receipt;
}

test('offer numbers continue after the first hundred of a year', async (t) => {
    createTestDb();
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2041-06-01T10:00:00Z'),
    });
    const invoiceData = await baseInvoice();
    for (let count = 0; count < 101; count++) {
        await createInvoice(invoiceData);
    }

    const offer = await ensureInvoiceForTransaction({
        transactionId: await createTransaction({
            accountId: invoiceData.accountId,
            amount: 2500,
            currency: 'eur',
            status: 'completed',
            stripePaymentId: randomUUID(),
        }),
        billingSnapshot: { billToEmail: 'kupac@example.com' },
        items: [
            {
                description: 'Narudžba',
                unitPriceCents: 2500,
                totalPriceCents: 2500,
            },
        ],
    });
    assert.ok('invoiceNumber' in offer);
    assert.equal(offer.invoiceNumber, 'PON-2041-0102');

    await createInvoice(invoiceData);
    const offers = await getInvoices(invoiceData.accountId);
    assert.deepEqual(
        offers.map((invoice) => invoice.invoiceNumber).sort(),
        Array.from(
            { length: 103 },
            (_, index) => `PON-2041-${`${index + 1}`.padStart(4, '0')}`,
        ),
    );
});

test('the next offer number counts deleted offers and skips unusual numbers', async (t) => {
    createTestDb();
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2042-06-01T10:00:00Z'),
    });
    const invoiceData = await baseInvoice();
    const deletedId = await createInvoice(invoiceData);
    await updateInvoice({ id: deletedId, invoiceNumber: 'PON-2042-0500' });
    await deleteInvoice(deletedId);
    for (const invoiceNumber of [
        'PON-2042-1754640000000',
        'PON-2042-0007-A',
        'PON-2042-',
    ]) {
        const id = await createInvoice(invoiceData);
        await updateInvoice({ id, invoiceNumber });
    }

    const next = await getInvoice(await createInvoice(invoiceData));
    assert.equal(next?.invoiceNumber, 'PON-2042-0501');
});

test('receipt numbers continue after a December payment gets its receipt in January', async (t) => {
    createTestDb();
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2043-01-04T09:00:00Z'),
    });
    const decemberPayment = new Date('2042-12-30T18:00:00Z');

    const first = await createPaidInvoiceWithReceipt(decemberPayment);
    const second = await createPaidInvoiceWithReceipt(new Date());
    const third = await createPaidInvoiceWithReceipt(decemberPayment);

    assert.deepEqual(
        [first, second, third].map((receipt) => receipt.yearReceiptNumber),
        ['2043-1', '2043-2', '2043-3'],
    );
    assert.deepEqual(
        (await getReceipt(first.receiptId))?.issuedAt,
        decemberPayment,
    );
});

test('the number of a deleted receipt is not used again', async (t) => {
    createTestDb();
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2044-01-04T09:00:00Z'),
    });

    const deleted = await createPaidInvoiceWithReceipt(
        new Date('2043-12-30T18:00:00Z'),
    );
    await softDeleteReceipt(deleted.receiptId);
    t.mock.timers.tick(1000);
    const second = await createPaidInvoiceWithReceipt(new Date());
    await softDeleteReceipt(second.receiptId);
    const third = await createPaidInvoiceWithReceipt(new Date());

    assert.deepEqual(
        [deleted, second, third].map((receipt) => receipt.yearReceiptNumber),
        ['2044-1', '2044-2', '2044-3'],
    );
});

test('offer and receipt numbers start again at midnight in Zagreb', async (t) => {
    createTestDb();
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2045-12-31T22:59:59.999Z'),
    });
    await createPaidInvoiceWithReceipt(new Date());
    const lastOfYear = await createPaidInvoiceWithReceipt(new Date());
    t.mock.timers.setTime(Date.parse('2045-12-31T23:00:00.000Z'));
    const firstOfYear = await createPaidInvoiceWithReceipt(new Date());

    const numbers = await Promise.all(
        [lastOfYear, firstOfYear].map(async ({ receiptId }) => {
            const receipt = await getReceipt(receiptId);
            return [
                receipt?.invoice?.invoiceNumber,
                receipt?.yearReceiptNumber,
            ];
        }),
    );
    assert.deepEqual(numbers, [
        ['PON-2045-0002', '2045-2'],
        ['PON-2046-0001', '2046-1'],
    ]);
});

test('receipt numbers are compared as numbers, not as text', async (t) => {
    const db = createTestDb();
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2047-06-01T10:00:00Z'),
    });
    for (const receiptNumber of ['1000', '9']) {
        const { receiptId } = await createPaidInvoiceWithReceipt(new Date());
        await db
            .update(receipts)
            .set({ receiptNumber, yearReceiptNumber: `2047-${receiptNumber}` })
            .where(eq(receipts.id, receiptId));
    }

    const next = await createPaidInvoiceWithReceipt(new Date());
    assert.equal(next.yearReceiptNumber, '2047-1001');
});
