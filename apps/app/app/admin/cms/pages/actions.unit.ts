import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.TZ = 'UTC';

const storage = await import('@gredice/storage');

type UpdateInput = Parameters<typeof storage.updateCmsPage>[0];
type CreateInput = Parameters<typeof storage.createCmsPage>[0];

const updates: UpdateInput[] = [];
const created: CreateInput[] = [];
const revalidated: string[] = [];
let pageState = 'draft';
let changedByColleague = false;
let storageError: Error | undefined;

mock.module('@gredice/storage', {
    exports: {
        ...storage,
        createCmsPage: async (input: CreateInput) => {
            created.push(input);
            return 12;
        },
        getCmsPage: async () => ({ slug: 'stara-adresa', state: pageState }),
        updateCmsPage: async (input: UpdateInput) => {
            updates.push(input);
            if (storageError) {
                throw storageError;
            }
            return changedByColleague
                ? null
                : {
                      slug: 'sadnja',
                      state: input.state ?? pageState,
                      updatedAt: new Date('2026-12-26T09:00:01.250Z'),
                  };
        },
    },
});
mock.module('next/cache', {
    exports: { revalidatePath: (path: string) => revalidated.push(path) },
});
mock.module('next/navigation', {
    exports: {
        redirect: (path: string) => {
            throw new Error(`redirect ${path}`);
        },
    },
});
mock.module('../../../../lib/revalidation/publicNewsPages.ts', {
    exports: { revalidatePublicNewsPages: async () => {} },
});
mock.module('../../../../lib/auth/auth.ts', {
    exports: {
        auth: async () => ({ user: { id: 'user-1', userName: 'admin' } }),
    },
});

const { autosaveCmsPageAction, createCmsPageAction, updateCmsPageAction } =
    await import('./actions.ts');

const loadedVersion = '2026-12-26T09:00:00.125Z';
const allPages = { kind: '', q: '', state: '' };

function pageForm(values: Record<string, string> = {}) {
    const form = new FormData();
    for (const [name, value] of Object.entries({
        content: '[]',
        slug: 'sadnja',
        title: 'Sadnja',
        updatedAt: loadedVersion,
        ...values,
    })) {
        form.set(name, value);
    }
    return form;
}

test.beforeEach(() => {
    updates.length = 0;
    created.length = 0;
    revalidated.length = 0;
    pageState = 'draft';
    changedByColleague = false;
    storageError = undefined;
});

test('an automatic save never changes the status, even when an old page sends one', async () => {
    const result = await autosaveCmsPageAction(
        12,
        pageForm({ state: 'published', publishState: 'published' }),
    );

    assert.equal(result.success, true);
    assert.equal(updates.length, 1);
    assert.equal(updates[0]?.state, undefined);
    assert.equal(updates[0]?.title, 'Sadnja');
});

test('a save carries the version of the tab and gives back the new one', async () => {
    const result = await autosaveCmsPageAction(12, pageForm());

    assert.equal(updates[0]?.id, 12);
    assert.equal(updates[0]?.expectedUpdatedAt?.toISOString(), loadedVersion);
    assert.ok(result.success);
    assert.equal(result.updatedAt, '2026-12-26T09:00:01.250Z');
    assert.deepEqual(revalidated, [
        '/admin/cms/pages',
        '/admin/cms/pages/12/edit',
    ]);
});

test('a page that somebody else changed is a conflict, not a success', async () => {
    changedByColleague = true;
    const conflict = {
        success: false,
        conflict: true,
        message:
            'Ova stranica je u međuvremenu promijenjena. Tvoja promjena nije spremljena. Kopiraj svoj tekst pa osvježi stranicu.',
    };

    assert.deepEqual(await autosaveCmsPageAction(12, pageForm()), conflict);
    assert.deepEqual(
        await updateCmsPageAction(
            12,
            null,
            pageForm({ publishState: 'published' }),
        ),
        conflict,
    );
    assert.deepEqual(revalidated, []);
});

test('a page opened before versions were sent is refused with a message', async () => {
    for (const updatedAt of ['', 'jučer', '2026-12-26T09:00']) {
        const result = await autosaveCmsPageAction(12, pageForm({ updatedAt }));
        assert.equal(result.success, false);
        assert.match(result.message, /Kopiraj svoj tekst pa osvježi stranicu/);
    }
    assert.equal(updates.length, 0);
});

test('only the publishing buttons change the status', async () => {
    const published = await updateCmsPageAction(
        12,
        null,
        pageForm({ publishState: 'published' }),
    );
    assert.equal(updates[0]?.state, 'published');
    assert.equal(updates[0]?.expectedUpdatedAt?.toISOString(), loadedVersion);
    assert.ok(published?.success);
    assert.equal(published.updatedAt, '2026-12-26T09:00:01.250Z');
    assert.ok(revalidated.includes('/api/directories/pages/stara-adresa'));
    assert.ok(revalidated.includes('/api/directories/pages/sadnja'));

    await updateCmsPageAction(12, null, pageForm({ state: 'published' }));
    assert.equal(updates[1]?.state, undefined);
    await updateCmsPageAction(12, null, pageForm({ publishState: 'obrisano' }));
    assert.equal(updates[2]?.state, undefined);
});

test('an automatic save of a published page refreshes the public pages', async () => {
    pageState = 'published';
    await autosaveCmsPageAction(12, pageForm());

    assert.ok(revalidated.includes('/api/directories/pages/stara-adresa'));
    assert.ok(revalidated.includes('/api/directories/pages/sadnja'));
});

test('a save also says which status its editor shows, without writing it', async () => {
    await autosaveCmsPageAction(12, pageForm({ expectedState: 'published' }));
    await autosaveCmsPageAction(12, pageForm({ expectedState: 'obrisano' }));
    await autosaveCmsPageAction(12, pageForm());

    assert.deepEqual(
        updates.map(({ expectedState, state }) => ({ expectedState, state })),
        [
            { expectedState: 'published', state: undefined },
            { expectedState: undefined, state: undefined },
            { expectedState: undefined, state: undefined },
        ],
    );
});

test('a publishing button pressed again refreshes the pages the lost one may have missed', async () => {
    for (const state of ['published', 'draft']) {
        // The lost request has already changed the status.
        pageState = state;
        revalidated.length = 0;
        const result = await updateCmsPageAction(
            12,
            null,
            pageForm({ publishState: state }),
        );

        assert.equal(result.success, true);
        assert.ok(revalidated.includes('/admin/cms/pages/12/edit'), state);
        assert.ok(revalidated.includes('/api/directories/pages/sadnja'), state);
    }

    pageState = 'in-review';
    revalidated.length = 0;
    await updateCmsPageAction(12, null, pageForm({ publishState: 'draft' }));
    assert.deepEqual(revalidated, [
        '/admin/cms/pages',
        '/admin/cms/pages/12/edit',
    ]);
});

test('the publication date is saved at the exact moment the form sent', async () => {
    await autosaveCmsPageAction(
        12,
        pageForm({ publishedAt: '2026-12-28T07:00:00.000Z' }),
    );
    await autosaveCmsPageAction(12, pageForm({ publishedAt: '' }));

    const [typed, empty] = updates.map(({ publishedAt }) => publishedAt);
    assert.ok(typed instanceof Date);
    assert.equal(typed.toISOString(), '2026-12-28T07:00:00.000Z');
    assert.equal(empty, null);
});

test('a publication date without a zone is refused instead of read on the server clock', async () => {
    const form = pageForm({ publishedAt: '2026-12-28T08:00' });
    const refusal = {
        success: false,
        message:
            'Datum objave: vrijeme nije ispravno. Osvježi stranicu i pokušaj ponovno.',
    };

    assert.deepEqual(await autosaveCmsPageAction(12, form), refusal);
    assert.deepEqual(await updateCmsPageAction(12, null, form), refusal);
    assert.deepEqual(await createCmsPageAction(allPages, null, form), refusal);
    assert.equal(updates.length, 0);
    assert.equal(created.length, 0);
});

test('an error of the storage comes back as a message', async () => {
    storageError = new Error('Naslov stranice je obavezan.');

    assert.deepEqual(await autosaveCmsPageAction(12, pageForm()), {
        success: false,
        message: 'Naslov stranice je obavezan.',
    });
    assert.deepEqual(revalidated, []);
});

test('a new page needs no version and opens its editor', async () => {
    await assert.rejects(
        createCmsPageAction(allPages, null, pageForm({ updatedAt: '' })),
        /^Error: redirect \/admin\/cms\/pages\/12\/edit$/,
    );
    assert.equal(created[0]?.title, 'Sadnja');
    assert.equal(created[0]?.state, undefined);
});
