import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    createAdminFilterView,
    deleteAdminFilterView,
    getAdminFilterViews,
    users,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('personal views are scoped by owner and page, preserve relative rules, and never overwrite a matching name', async (context) => {
    const db = createTestDb();
    const owner = randomUUID();
    const other = randomUUID();
    const path = '/admin/delivery/requests';
    const anotherPath = '/admin/operations';
    const name = 'Danas';
    const values = {
        status: 'ready,preparing',
        from: 'today',
        sort: 'name',
        direction: 'asc',
        q: 'žuto',
    };
    context.after(async () => {
        await db.delete(users).where(inArray(users.id, [owner, other]));
    });
    await db.insert(users).values(
        [owner, other].map((id) => ({
            id,
            role: 'admin',
            userName: `${id}@example.test`,
        })),
    );
    const original = await createAdminFilterView(owner, path, name, values);
    assert.ok(original);
    assert.deepEqual(original.values, values);
    assert.equal(original.name, name);
    assert.deepEqual(await getAdminFilterViews(other, path), []);
    assert.deepEqual(await getAdminFilterViews(owner, anotherPath), []);
    assert.equal(
        await createAdminFilterView(owner, path, name, { from: 'all' }),
        undefined,
    );
    const separateOwner = await createAdminFilterView(other, path, name, {
        from: 'yesterday',
    });
    const separatePath = await createAdminFilterView(owner, anotherPath, name, {
        from: 'today',
    });
    assert.ok(separateOwner);
    assert.ok(separatePath);

    assert.equal(await deleteAdminFilterView(other, path, original.id), false);
    assert.equal(
        await deleteAdminFilterView(owner, anotherPath, original.id),
        false,
    );
    assert.deepEqual(await getAdminFilterViews(owner, path), [original]);
    assert.equal(await deleteAdminFilterView(owner, path, original.id), true);
    assert.equal(await deleteAdminFilterView(owner, path, original.id), false);
    assert.deepEqual(await getAdminFilterViews(owner, path), []);
    assert.deepEqual(await getAdminFilterViews(owner, anotherPath), [
        separatePath,
    ]);
    assert.deepEqual(await getAdminFilterViews(other, path), [separateOwner]);

    await db.delete(users).where(eq(users.id, owner));
    assert.deepEqual(await getAdminFilterViews(owner, anotherPath), []);
    assert.deepEqual(await getAdminFilterViews(other, path), [separateOwner]);
});
