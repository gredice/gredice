// The pages import it with the sign-in dialog, which only loads on a server.
export { AdminPageHeader } from '../components/admin/navigation/AdminPageHeader';

const issueDate = new Date('2026-12-01T00:00:00Z');

const offer = {
    invoiceNumber: 'PON-2026-7',
    accountId: 'account-test',
    transactionId: null,
    subtotal: '26.20',
    taxAmount: '0.00',
    totalAmount: '26.20',
    currency: 'eur',
    issueDate,
    dueDate: new Date('2026-12-31T00:00:00Z'),
    paidDate: null,
    billToName: 'Ana Anić',
    billToEmail: 'ana@example.com',
    billToAddress: 'Ilica 1',
    notes: 'Stara napomena',
    terms: 'Platiti u 30 dana',
    createdAt: issueDate,
    updatedAt: issueDate,
    // Lines read together with their offer have no trailing zeros.
    invoiceItems: [
        {
            id: 71,
            description: 'Salata',
            quantity: '2',
            unitPrice: '3.1',
            totalPrice: '6.2',
        },
        {
            id: 72,
            description: 'Dostava',
            quantity: '1',
            unitPrice: '20',
            totalPrice: '20',
        },
    ],
};

/**
 * The offer with id 1 is a draft, 2 is pending, 3 is locked and 4 is paid. The
 * lines of the draft with id 5 do not add up to its amount.
 */
export const getInvoice = async (id: number) => ({
    ...offer,
    ...(id === 5 && { subtotal: '30.00', totalAmount: '30.00' }),
    id,
    status: ['draft', 'pending', 'sent', 'paid', 'draft'][id - 1],
});

/** The receipt with id 1 waits for the tax office, 2 is confirmed by it. */
export const getReceipt = async (id: number) => ({
    id,
    invoiceId: 4,
    receiptNumber: '12',
    yearReceiptNumber: '2026-12',
    subtotal: '26.20',
    taxAmount: '0.00',
    totalAmount: '26.20',
    currency: 'eur',
    cisStatus: id === 2 ? 'confirmed' : 'pending',
    jir: id === 2 ? 'made-up-jir' : null,
    createdAt: issueDate,
    updatedAt: issueDate,
});

export const getTransaction = async (id: number) => ({
    id,
    status: 'completed',
    amount: 2620,
    createdAt: issueDate,
    invoices: [],
});

export const getBillingReconciliationIssues = async () => ({
    transactionsWithoutInvoices: [],
    paidInvoicesWithoutReceipts: [],
    receiptsNeedingFiscalization: [],
    missingBillingDocumentEmails: [],
    failedBillingDocumentEmails: [],
});

export const auth = async () => {};
export const InvoicesTable = () => null;

const accounts = [
    { id: 'account-test', email: 'ana@example.com', displayName: 'Ana Anić' },
    { id: 'account-ivo', email: 'ivo@example.com', displayName: 'Ivo Ivić' },
];

// With `billingLookupWaits` the answer comes after a "lookup-answered" event,
// and never after a "lookup-lost" event.
export const getAccountDetailsAction = async (id: string) => {
    const { dataset } = document.documentElement;
    if (dataset.billingLookupWaits) {
        delete dataset.billingLookupWaits;
        await new Promise((resolve, reject) => {
            window.addEventListener('lookup-answered', resolve, { once: true });
            window.addEventListener('lookup-lost', reject, { once: true });
        });
    }
    return dataset.billingLookupError
        ? { success: false, error: dataset.billingLookupError }
        : {
              success: true,
              account: accounts.find((account) => account.id === id) ?? null,
          };
};
export const getTransactionsAction = async () => ({
    success: true,
    transactions: [
        {
            id: 5,
            accountId: 'account-test',
            amount: 2620,
            currency: 'EUR',
            status: 'paid',
            stripePaymentId: 'pi_test',
        },
        {
            id: 6,
            accountId: 'account-ivo',
            amount: 1200,
            currency: 'EUR',
            status: 'paid',
            stripePaymentId: 'pi_ivo',
        },
    ],
});
export const getInvoiceReceiptAction = async () => ({
    success: true,
    receipt: null,
});
export const getShoppingCartsAction = async (accountId: string) => ({
    success: true,
    shoppingCarts: [
        {
            id: 12,
            accountId,
            status: 'paid',
            items: [
                { amount: 3, entityName: 'Salata', unitPrice: 3.99 },
                { amount: 2, entityName: 'Zalijevanje', unitPrice: 1.99 },
            ],
        },
        {
            id: 13,
            accountId,
            status: 'paid',
            items: [
                { amount: 1, entityName: 'Rotkvica', unitPrice: 2.5 },
                { amount: 4, entityName: 'Stara sorta', unitPrice: null },
            ],
        },
    ],
});

// Lists the calls on the page, so a test can see what was really sent.
async function record(...call: unknown[]) {
    const { dataset } = document.documentElement;
    dataset.billingCalls = JSON.stringify([
        ...JSON.parse(dataset.billingCalls ?? '[]'),
        call,
    ]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    return dataset.billingError
        ? { success: false, error: dataset.billingError }
        : { success: true, invoiceId: 99 };
}

export const createInvoiceAction = (data: unknown) => record('create', data);
export const updateInvoiceAction = (data: unknown) => record('update', data);
export const changeInvoiceStatusAction = (id: number, status: string) =>
    record('status', id, status);
export const cancelInvoiceAction = (id: number) => record('cancel', id);
export const deleteInvoiceAction = (id: number) => record('delete', id);
export const createReceiptAction = (id: number) => record('receipt', id);
export const fiscalizeReceiptAction = (id: number) => record('fiscalize', id);
export const deleteReceiptAction = (id: number) => record('deleteReceipt', id);
export const generateInvoiceForTransactionAction = (id: number) =>
    record('generate', id);
