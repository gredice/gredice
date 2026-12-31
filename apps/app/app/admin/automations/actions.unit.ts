import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const storage = await import('@gredice/storage');

type UpdateInput = Parameters<typeof storage.updateAutomationDefinition>[1];
type CreateInput = Parameters<typeof storage.createAutomationDefinition>[0];

const updates: UpdateInput[] = [];
const created: CreateInput[] = [];
const revalidated: string[] = [];
let changedByColleague = false;
let isDeleted = false;

const graph = {
    nodes: [
        {
            id: 'trigger',
            kind: 'trigger' as const,
            moduleKey: storage.automationModuleKeys.triggerScheduleMonthly,
            position: { x: 0, y: 0 },
            config: { dayOfMonth: 1, timeZone: 'Europe/Zagreb' },
        },
        {
            id: 'log',
            kind: 'action' as const,
            moduleKey: storage.automationModuleKeys.actionLog,
            position: { x: 280, y: 0 },
            config: { message: 'Bilješka' },
        },
    ],
    edges: [{ id: 'trigger-log', source: 'trigger', target: 'log' }],
};
const newVersion = new Date('2026-12-26T09:00:01.250Z');

mock.module('@gredice/storage', {
    exports: {
        ...storage,
        createAutomationDefinition: async (input: CreateInput) => {
            created.push(input);
            return { id: 8, updatedAt: newVersion };
        },
        getAutomationDefinitionById: async () =>
            isDeleted ? null : { id: 8, graph },
        getAutomationDefinitionByKey: async () => null,
        updateAutomationDefinition: async (_id: number, input: UpdateInput) => {
            updates.push(input);
            return changedByColleague || isDeleted
                ? null
                : { id: 8, updatedAt: newVersion };
        },
    },
});
mock.module('next/cache', {
    exports: { revalidatePath: (path: string) => revalidated.push(path) },
});
mock.module('../../../lib/auth/auth.ts', {
    exports: { auth: async () => ({ userId: 'user-1' }) },
});

const { saveAutomationDefinitionAction, updateAutomationStatusAction } =
    await import('./actions.ts');

const loadedVersion = '2026-12-26T09:00:00.125Z';
const draft = {
    id: 8,
    updatedAt: loadedVersion,
    key: 'mjesecna-biljeska',
    name: 'Mjesečna bilješka',
    maxConcurrentRuns: 1,
    graph,
};
const conflict = {
    ok: false,
    errors: [
        'Ova automatizacija je u međuvremenu promijenjena. Tvoja promjena nije spremljena. Zapiši svoje izmjene pa osvježi stranicu.',
    ],
    conflict: true,
};

test.beforeEach(() => {
    updates.length = 0;
    created.length = 0;
    revalidated.length = 0;
    changedByColleague = false;
    isDeleted = false;
});

test('a save never changes the status, even when an old page sends one', async () => {
    const oldPageDraft = { ...draft, status: 'enabled' };
    const result = await saveAutomationDefinitionAction(oldPageDraft);

    assert.equal(result.ok, true);
    assert.equal(updates.length, 1);
    assert.equal('status' in (updates[0] ?? {}), false);
});

test('a save passes on the shown status, which is only compared', async () => {
    await saveAutomationDefinitionAction({
        ...draft,
        expectedStatus: 'disabled',
    });

    assert.equal(updates[0]?.expectedStatus, 'disabled');
    assert.equal('status' in (updates[0] ?? {}), false);
});

test('a save carries the version of the tab and gives back the new one', async () => {
    assert.deepEqual(await saveAutomationDefinitionAction(draft), {
        ok: true,
        automationId: 8,
        updatedAt: newVersion.toISOString(),
    });
    assert.equal(updates[0]?.expectedUpdatedAt?.toISOString(), loadedVersion);
});

test('a status change carries the version too', async () => {
    assert.deepEqual(
        await updateAutomationStatusAction(8, 'disabled', loadedVersion),
        {
            ok: true,
            automationId: 8,
            updatedAt: newVersion.toISOString(),
        },
    );
    assert.equal(updates[0]?.status, 'disabled');
    assert.equal(updates[0]?.expectedUpdatedAt?.toISOString(), loadedVersion);
});

test('an automation that somebody else changed is a conflict', async () => {
    changedByColleague = true;

    assert.deepEqual(await saveAutomationDefinitionAction(draft), conflict);
    assert.deepEqual(
        await updateAutomationStatusAction(8, 'enabled', loadedVersion),
        conflict,
    );
    assert.deepEqual(revalidated, []);
});

test('a deleted automation is not found instead of a conflict', async () => {
    isDeleted = true;
    const notFound = {
        ok: false,
        errors: ['Definicija automatizacije nije pronađena.'],
    };

    assert.deepEqual(await saveAutomationDefinitionAction(draft), notFound);
    assert.deepEqual(
        await updateAutomationStatusAction(8, 'enabled', loadedVersion),
        notFound,
    );
});

test('an editor opened before versions were sent is refused with a message', async () => {
    for (const updatedAt of [undefined, null, '', '2026-12-26T09:00']) {
        const saved = await saveAutomationDefinitionAction({
            ...draft,
            updatedAt,
        });
        assert.equal(saved.ok, false);
        assert.match(
            saved.ok ? '' : saved.errors.join(' '),
            /Zapiši svoje izmjene pa osvježi stranicu/,
        );
    }
    const disabled = await updateAutomationStatusAction(8, 'disabled', null);
    assert.equal(disabled.ok, false);
    assert.equal(updates.length, 0);
});

test('a new automation needs no version and starts as a draft', async () => {
    const result = await saveAutomationDefinitionAction({
        ...draft,
        id: undefined,
        updatedAt: null,
    });

    assert.deepEqual(result, {
        ok: true,
        automationId: 8,
        updatedAt: newVersion.toISOString(),
    });
    assert.equal(updates.length, 0);
    assert.equal(created.length, 1);
    assert.equal(created[0]?.status, undefined);
});
