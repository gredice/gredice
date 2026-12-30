import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import {
    forbidden,
    unauthorized,
} from 'next/dist/client/components/navigation.react-server';
import { neonPoolErrorDetails } from '../../../../../../packages/storage/src/neonPoolError';

// `experimental.authInterrupts` in the Next config sets this for the app.
process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = 'true';

const saved: unknown[][] = [];
const refreshed: string[] = [];
const logged: unknown[][] = [];
let checkSession: () => void = () => {};
let createResult: () => unknown = () => 99;
let updateResult: () => unknown = () => ({ status: 'updated' });

const cartItem = {
    cartId: 12,
    amount: 1,
    currency: 'eur',
    status: 'paid',
    entityTypeName: 'plantSort',
};
const carts = [
    {
        id: 12,
        accountId: 'account-test',
        createdAt: new Date('2026-12-01T10:00:00Z'),
        items: [
            { ...cartItem, id: 1, entityId: '42', amount: 3 },
            {
                ...cartItem,
                id: 2,
                entityId: '7',
                entityTypeName: 'operation',
            },
            { ...cartItem, id: 3, entityId: '43' },
            { ...cartItem, id: 4, entityId: '44' },
            { ...cartItem, id: 5, entityId: '42', currency: 'sunflower' },
        ],
    },
];
const catalogue: Record<string, unknown[]> = {
    plantSort: [
        {
            id: 42,
            information: {
                name: 'Salata',
                plant: { prices: { perPlant: 3.99 } },
            },
        },
        { id: 43, information: { name: 'Bez cijene' } },
    ],
    operation: [
        {
            id: 7,
            information: { label: 'Zalijevanje' },
            prices: { perOperation: 1.99 },
        },
    ],
};

mock.module('@gredice/storage', {
    exports: {
        createInvoice: async (...input: unknown[]) => {
            saved.push(input);
            return createResult();
        },
        getAccount: async () => null,
        getAccountUsers: async () => [],
        getAllShoppingCarts: async () => carts,
        getAllTransactions: async () => [],
        getEntitiesFormatted: async (type: string) => catalogue[type],
        getOrCreateShoppingCart: async () => null,
        neonPoolErrorDetails,
        updateInvoiceWithItems: async (...input: unknown[]) => {
            saved.push(input);
            return updateResult();
        },
    },
});
mock.module('next/cache', {
    exports: { revalidatePath: (path: string) => refreshed.push(path) },
});
mock.module('../../../../lib/auth/auth.ts', {
    exports: {
        auth: async (roles: string[]) => {
            assert.deepEqual(roles, ['admin']);
            checkSession();
        },
    },
});
mock.method(console, 'error', (...message: unknown[]) => {
    logged.push(message);
});

const { updateInvoiceAction } = await import('../[invoiceId]/edit/actions.ts');
const {
    createInvoiceAction,
    getAccountDetailsAction,
    getShoppingCartAction,
    getShoppingCartsAction,
    getTransactionsAction,
} = await import('../create/actions.ts');

const line = { description: 'Salata', quantity: '3', unitPrice: '3.33' };
const offer = {
    currency: 'eur',
    status: 'draft',
    billToName: 'Ana Anić',
    billToEmail: 'ana@example.com',
    billToAddress: 'Ilica 1',
    billToCity: 'Zagreb',
    billToState: 'Grad Zagreb',
    billToZip: '10000',
    billToCountry: 'Hrvatska',
    notes: 'Napomena',
    terms: 'Uvjeti',
    vatEnabled: true,
    items: [line],
};
const edited = {
    ...offer,
    id: 7,
    updatedAt: '2026-12-02T08:30:00.123Z',
    issueDate: '2026-12-01',
    dueDate: '2026-12-31',
};
const added = {
    ...offer,
    accountId: 'account-test',
    transactionId: '5',
    issueDate: new Date('2026-12-01T00:00:00Z'),
    dueDate: new Date('2026-12-31T00:00:00Z'),
};

beforeEach(() => {
    saved.length = 0;
    refreshed.length = 0;
    logged.length = 0;
    checkSession = () => {};
    createResult = () => 99;
    updateResult = () => ({ status: 'updated' });
});

test('an emptied optional field is saved as empty', async () => {
    const emptied = {
        billToName: '',
        billToAddress: ' ',
        billToCity: '',
        billToState: '',
        billToZip: '',
        billToCountry: '',
        notes: '',
        terms: '\n',
    };

    assert.deepEqual(await updateInvoiceAction({ ...edited, ...emptied }), {
        success: true,
    });
    assert.deepEqual(saved, [
        [
            {
                id: 7,
                currency: 'eur',
                status: 'draft',
                billToEmail: 'ana@example.com',
                ...Object.fromEntries(
                    Object.keys(emptied).map((field) => [field, null]),
                ),
                issueDate: new Date('2026-12-01T00:00:00Z'),
                dueDate: new Date('2026-12-31T00:00:00Z'),
            },
            [line],
            {
                expectedUpdatedAt: new Date('2026-12-02T08:30:00.123Z'),
                vatEnabled: true,
            },
        ],
    ]);
    assert.deepEqual(refreshed, ['/admin/invoices/7', '/admin/invoices']);
});

test('an offer without an email or a date is not saved', async () => {
    assert.deepEqual(
        await updateInvoiceAction({ ...edited, billToEmail: ' ' }),
        { success: false, error: 'Upiši email kupca.' },
    );
    assert.deepEqual(await updateInvoiceAction({ ...edited, dueDate: '' }), {
        success: false,
        error: 'Upiši datum izdavanja i datum dospijeća.',
    });
    assert.deepEqual(saved, []);
});

test('a save that does not go through says why, and logs no customer data', async () => {
    updateResult = () => ({
        status: 'refused',
        message: 'Ponuda više ne postoji.',
    });
    assert.deepEqual(await updateInvoiceAction(edited), {
        success: false,
        error: 'Ponuda više ne postoji.',
    });

    // The database quotes the whole row when a value is missing.
    createResult = updateResult = () => {
        throw new Error('Failed query, params: Ana Anić,ana@example.com', {
            cause: Object.assign(new Error('null value in "bill_to_name"'), {
                code: '23502',
                detail: 'Failing row contains (7, Ana Anić, ana@example.com)',
            }),
        });
    };
    const failed = {
        success: false,
        error: 'Došlo je do pogreške. Pokušaj ponovno.',
    };
    assert.deepEqual(await updateInvoiceAction(edited), failed);
    assert.deepEqual(await createInvoiceAction(added), failed);
    assert.deepEqual(refreshed, []);
    assert.deepEqual(logged, [
        [
            'Offer update failed',
            { invoiceId: 7, error: { kind: 'error', code: '23502' } },
        ],
        [
            'Offer creation failed',
            {
                accountId: 'account-test',
                transactionId: '5',
                error: { kind: 'error', code: '23502' },
            },
        ],
    ]);

    // An error of our own has no code, so its message is logged.
    logged.length = 0;
    createResult = updateResult = () => {
        throw new Error('Failed query, params: Ana Anić', {
            cause: new Error('No free offer number'),
        });
    };
    assert.deepEqual(await updateInvoiceAction(edited), failed);
    // The database driver names no cause, only the customer.
    createResult = () => {
        throw new Error('Failed query, params: Ana Anić');
    };
    assert.deepEqual(await createInvoiceAction(added), failed);
    assert.partialDeepStrictEqual(
        logged.map(([, details]) => details),
        [
            {
                error: {
                    kind: 'error',
                    code: undefined,
                    reason: 'No free offer number',
                },
            },
            { error: { kind: 'error', code: undefined } },
        ],
    );
    assert.doesNotMatch(JSON.stringify(logged), /Ana/);
});

test('without an admin session the form gets an answer', async () => {
    for (const refuse of [forbidden, unauthorized]) {
        checkSession = refuse;
        const refused = {
            success: false,
            error: 'Nisi prijavljen kao admin. Prijavi se u drugoj kartici i pokušaj ponovno.',
        };
        // Any other answer is a page that replaces the form and its text.
        assert.deepEqual(await updateInvoiceAction(edited), refused);
        assert.deepEqual(await createInvoiceAction(added), refused);
        assert.deepEqual(await getTransactionsAction(), refused);
        assert.deepEqual(await getShoppingCartsAction(), refused);
        assert.deepEqual(await getShoppingCartAction('a'), refused);
        assert.deepEqual(await getAccountDetailsAction('a'), refused);
    }

    checkSession = () => {
        throw new Error('connection lost');
    };
    await assert.rejects(
        updateInvoiceAction(edited),
        /^Error: connection lost/,
    );
    await assert.rejects(createInvoiceAction(added), /^Error: connection lost/);
    assert.deepEqual(saved, []);
});

test('an account nobody has is an answer, because every typed letter asks', async () => {
    assert.deepEqual(await getAccountDetailsAction('a'), {
        success: true,
        account: null,
    });
    assert.deepEqual(logged, []);
});

test('a page from before the release cannot save', async () => {
    const outdated = {
        success: false,
        error: 'Stranica je zastarjela. Osvježi je i pokušaj ponovno.',
    };
    // Exactly what the released form sent: no `vatEnabled` for a new offer and
    // no `updatedAt` for an existing one.
    const { vatEnabled, items: _, ...fields } = offer;
    const releasedNew = {
        ...fields,
        accountId: 'account-test',
        transactionId: '',
        subtotal: '100',
        taxAmount: '25',
        totalAmount: '125',
        issueDate: added.issueDate,
        dueDate: added.dueDate,
        items: [
            {
                description: 'Salata',
                quantity: '1',
                unitPrice: '100',
                totalPrice: '100',
            },
        ],
    };
    const releasedEdit = {
        ...fields,
        accountId: 'account-test',
        transactionId: '',
        issueDate: edited.issueDate,
        dueDate: edited.dueDate,
        vatEnabled,
        id: 7,
        subtotal: 100,
        taxAmount: 25,
        totalAmount: 125,
        items: [
            {
                id: 71,
                description: 'Salata',
                quantity: 1,
                unitPrice: 100,
                totalPrice: 100,
            },
        ],
    };

    assert.deepEqual(
        await Reflect.apply(createInvoiceAction, undefined, [releasedNew]),
        outdated,
    );
    assert.deepEqual(
        await Reflect.apply(updateInvoiceAction, undefined, [releasedEdit]),
        outdated,
    );
    assert.deepEqual(saved, []);
});

test('a new offer is stored with the total of its lines', async () => {
    // Totals that come from the browser must not be believed.
    const data = { ...added, totalAmount: '1.00' };

    assert.deepEqual(await createInvoiceAction(data), {
        success: true,
        invoiceId: 99,
    });
    assert.deepEqual(
        await createInvoiceAction({
            ...data,
            items: [line, { ...line, unitPrice: '' }],
        }),
        { success: false, error: 'Stavka 2: upiši jediničnu cijenu.' },
    );
    assert.equal(saved.length, 1);
    const [header, items] = saved[0];
    assert.ok(header && typeof header === 'object');
    assert.partialDeepStrictEqual(header, {
        subtotal: '9.99',
        taxAmount: '2.50',
        totalAmount: '12.49',
    });
    assert.deepEqual(items, [
        {
            description: 'Salata',
            quantity: '3.00',
            unitPrice: '3.33',
            totalPrice: '9.99',
        },
    ]);
});

test('the cart picker gets the prices of the cart page', async () => {
    const { shoppingCarts } = await getShoppingCartsAction('account-test');

    assert.deepEqual(
        shoppingCarts?.map(({ id, items }) => [
            id,
            items.map((item) => [item.amount, item.entityName, item.unitPrice]),
        ]),
        [
            [
                12,
                [
                    [3, 'Salata', 3.99],
                    [1, 'Zalijevanje', 1.99],
                    [1, 'Bez cijene', null],
                    [1, 'plantSort 44', null],
                ],
            ],
        ],
    );
});
