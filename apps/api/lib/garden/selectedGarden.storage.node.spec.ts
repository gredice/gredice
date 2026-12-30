import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    gardenPreviewContentType,
    gardenPreviewRendererVersion,
    gardenPreviewRendererVersionHeader,
    gardenPreviewSourceRevisionHeader,
} from '@gredice/js/gardenPreviews';
import {
    gardenIdHeader,
    raisedBedIdHeader,
    selectedGardenRequest,
    selectedRaisedBedRequest,
} from '@gredice/js/gardenSelection';
import {
    accounts,
    accountUsers,
    closeStorage,
    farms,
    gardens,
    raisedBeds,
    storage,
    users,
} from '@gredice/storage';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import accountsRoutes from '../../app/api/_handlers/accountsRoutes';
import routes from '../../app/api/_handlers/gardensRoutes';
import { createJwt } from '../auth/auth';

test('private garden and bed selections enforce the numeric route permissions', {
    skip: process.env.TEST_ENV !== '1' || !process.env.POSTGRES_URL,
}, async (t) => {
    if (
        process.env.GREDICE_CI_NETWORK_ISOLATION !== '1' ||
        process.env.POSTGRES_URL !==
            'postgresql://postgres@127.0.0.1:5432/gredice_ci'
    ) {
        assertDisposableStorageTestDatabase();
    }
    const env = process.env;
    t.after(async () => {
        process.env = env;
        await closeStorage();
    });
    process.env = {
        ...env,
        GREDICE_JWT_SIGN_SECRET: randomBytes(32).toString('base64'),
    };

    const db = storage();
    async function member() {
        const accountId = randomUUID();
        const userId = randomUUID();
        await db.insert(accounts).values({ id: accountId });
        await db.insert(users).values({
            id: userId,
            userName: `${userId}@example.test`,
            displayName: 'Ana',
            role: 'user',
        });
        await db.insert(accountUsers).values({ accountId, userId });
        return {
            accountId,
            authorization: `Bearer ${await createJwt(userId, '1h')}`,
        };
    }
    const owner = await member();
    const other = await member();
    const [farm] = await db
        .insert(farms)
        .values({ name: 'Farm', latitude: 45, longitude: 16 })
        .returning();
    const [garden] = await db
        .insert(gardens)
        .values({
            accountId: owner.accountId,
            farmId: farm.id,
            name: 'Vrt',
            isPublic: false,
        })
        .returning();
    const [bed] = await db
        .insert(raisedBeds)
        .values({
            gardenId: garden.id,
            accountId: owner.accountId,
            name: 'Bed',
        })
        .returning();

    const selection = selectedGardenRequest(garden.id);
    const bedSelection = selectedRaisedBedRequest(garden.id, bed.id);
    const alias = `/${selection.param.gardenId}`;
    const bedAlias = `/${bedSelection.param.gardenId}/raised-beds/${bedSelection.param.raisedBedId}`;
    assert.equal(alias, '/selected');
    assert.equal(bedAlias, '/selected/raised-beds/selected');

    const drops = accountsRoutes.getCurrentSunflowersDropsGardensByGardenId;
    const dropPath = '/current/sunflowers/drops/gardens';
    const selectedDrop = dropPath + alias;
    assert.equal((await drops.request(selectedDrop)).status, 401);
    for (const id of [undefined, '0', '1e2', '2147483648']) {
        const headers = {
            authorization: owner.authorization,
            ...(id ? { [gardenIdHeader]: id } : {}),
        };
        assert.equal(
            (await drops.request(selectedDrop, { headers })).status,
            400,
        );
    }
    const foreign = await drops.request(selectedDrop, {
        headers: { authorization: other.authorization, ...selection.header },
    });
    assert.equal(foreign.status, 404);
    const drop = await drops.request(selectedDrop, {
        headers: { authorization: owner.authorization, ...selection.header },
    });
    assert.equal(drop.status, 200);
    assert.equal(drop.headers.get('Cache-Control'), 'private, no-store');
    const legacyDrop = await drops.request(`${dropPath}/${garden.id}`, {
        headers: {
            authorization: owner.authorization,
            [gardenIdHeader]: 'invalid',
        },
    });
    assert.equal(legacyDrop.status, 200);
    assert.deepEqual(await legacyDrop.json(), await drop.json());

    const reads = [
        { route: routes.getByGardenId, suffix: '' },
        { route: routes.getByGardenIdOperations, suffix: '/operations' },
        {
            route: routes.getByGardenIdRaisedBedNotifications,
            suffix: '/raised-bed-notifications',
        },
        {
            route: routes.getByGardenIdDetailedInspectionReports,
            suffix: '/detailed-inspection-reports',
        },
        {
            route: routes.getByGardenIdRaisedBedsByRaisedBedIdAiHistory,
            suffix: '/ai-history',
            bed: true,
        },
        {
            route: routes.getByGardenIdRaisedBedsByRaisedBedIdSensors,
            suffix: '/sensors',
            bed: true,
        },
    ];
    for (const read of reads) {
        const path: string = (read.bed ? bedAlias : alias) + read.suffix;
        const header = read.bed ? bedSelection.header : selection.header;
        const request = (authorization: string, ids: Record<string, string>) =>
            read.route.request(path, { headers: { authorization, ...ids } });
        assert.equal((await read.route.request(path)).status, 401, path);
        assert.equal(
            (
                await request(
                    owner.authorization,
                    read.bed ? selection.header : {},
                )
            ).status,
            400,
            path,
        );
        assert.equal(
            (await request(other.authorization, header)).status,
            404,
            path,
        );
        const result = await request(owner.authorization, header);
        assert.equal(result.status, 200, path);
        assert.equal(
            result.headers.get('Cache-Control'),
            'private, no-store',
            path,
        );
        const numeric =
            (read.bed
                ? `/${garden.id}/raised-beds/${bed.id}`
                : `/${garden.id}`) + read.suffix;
        const legacy = await read.route.request(numeric, {
            headers: {
                authorization: owner.authorization,
                [gardenIdHeader]: 'invalid',
                [raisedBedIdHeader]: 'invalid',
            },
        });
        assert.equal(legacy.status, 200, numeric);
    }
    const operations = (ids: Record<string, string>) =>
        routes.getByGardenIdOperations.request(
            '/selected/operations?raisedBedId=selected',
            {
                headers: { authorization: owner.authorization, ...ids },
            },
        );
    assert.equal((await operations(selection.header)).status, 400);
    assert.equal((await operations(bedSelection.header)).status, 200);
    assert.equal(
        (
            await operations({
                ...bedSelection.header,
                [raisedBedIdHeader]: String(bed.id + 1),
            })
        ).status,
        404,
    );

    for (const invalid of ['0', '1.2', '1abc', '2147483648']) {
        for (const header of [gardenIdHeader, raisedBedIdHeader]) {
            const result =
                await routes.getByGardenIdRaisedBedsByRaisedBedIdSensors.request(
                    `${bedAlias}/sensors`,
                    {
                        headers: {
                            authorization: owner.authorization,
                            ...bedSelection.header,
                            [header]: invalid,
                        },
                    },
                );
            assert.equal(result.status, 400, header);
        }
    }

    const preview = (authorization: string) =>
        routes.putByGardenIdPreview.request(`${alias}/preview`, {
            method: 'PUT',
            headers: {
                authorization,
                ...selection.header,
                'content-type': gardenPreviewContentType,
                [gardenPreviewRendererVersionHeader]:
                    gardenPreviewRendererVersion,
                [gardenPreviewSourceRevisionHeader]: '0'.repeat(64),
            },
        });
    assert.equal((await preview(other.authorization)).status, 404);
    const response = await preview(owner.authorization);
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
        error: 'Garden must be public before uploading a preview',
    });
});
