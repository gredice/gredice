import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BlockData } from '@gredice/directory-types';
import { seedDryingRack } from '@gredice/js/seedDryingRack';
import {
    GardenMutationOperationConflictError,
    type GardenMutationOperationJson,
    type GardenMutationOperationStoredResponse,
    hashGardenMutationOperationPayload,
    InsufficientSunflowersError,
} from '@gredice/storage';
import { resolveGardenBlockPlacement } from './blockPlacementService';
import {
    createPurchaseGardenBlockService,
    type PurchaseGardenBlockCommand,
    type PurchaseGardenBlockDependencies,
} from './purchaseGardenBlockService';

const timestamp = '2026-08-30T00:00:00.000Z';

function directoryBlock(
    id: number,
    name: string,
    options: Readonly<{
        price?: number;
        stackable?: boolean;
        type?: string;
    }> = {},
): BlockData {
    return {
        id,
        entityType: { id: 8, name: 'block', label: 'Blok' },
        slug: name.toLowerCase(),
        information: {
            name,
            label: name,
            shortDescription: name,
            fullDescription: name,
        },
        attributes: {
            height: 1,
            stackable: options.stackable ?? true,
            type: options.type ?? 'decoration',
            nightOnlyPurchase: false,
        },
        prices: { sunflowers: options.price ?? 75 },
        functions: { raisedBed: name === 'Raised_Bed', recycler: false },
        createdAt: timestamp,
        updatedAt: timestamp,
    };
}

type TestTransaction = Readonly<{ id: 'shared-transaction' }>;

type TestState = {
    balance: number;
    blocks: {
        id: string;
        name: string;
        paidSunflowers?: number | null;
        rotation: number | null;
        variant: number | null;
    }[];
    debits: { amount: number; reason: string }[];
    raisedBeds: { blockId: string; status: 'new' }[];
    receipts: Map<
        string,
        {
            kind: 'block-purchase';
            payloadHash: string;
            response: GardenMutationOperationStoredResponse;
        }
    >;
    stacks: { blocks: string[]; positionX: number; positionY: number }[];
};

type HarnessOptions = Readonly<{
    acquireTransactionClient?: () => Promise<() => void>;
    availableNow?: boolean;
    balance?: number;
    beforeDirectoryResult?: () => Promise<void>;
    blockName?: string;
    directoryPrice?: number;
    dependencyPreparationTimeoutMs?: number;
    failAfterDebit?: boolean;
    failCacheBust?: boolean;
    gardenAccountId?: string;
    sandbox?: boolean;
    withCanopy?: boolean;
}>;

function cloneState(state: TestState): TestState {
    return {
        balance: state.balance,
        blocks: state.blocks.map((block) => ({ ...block })),
        debits: state.debits.map((debit) => ({ ...debit })),
        raisedBeds: state.raisedBeds.map((raisedBed) => ({ ...raisedBed })),
        receipts: new Map(
            [...state.receipts].map(([key, receipt]) => [
                key,
                { ...receipt, response: { ...receipt.response } },
            ]),
        ),
        stacks: state.stacks.map((stack) => ({
            ...stack,
            blocks: [...stack.blocks],
        })),
    };
}

function storedResponse(value: unknown): GardenMutationOperationStoredResponse {
    if (!isStoredResponse(value)) {
        throw new TypeError('Expected stored response object');
    }
    return value;
}

function isStoredJson(value: unknown): value is GardenMutationOperationJson {
    if (
        value === null ||
        typeof value === 'boolean' ||
        typeof value === 'string'
    ) {
        return true;
    }
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.every(isStoredJson);
    return (
        typeof value === 'object' && Object.values(value).every(isStoredJson)
    );
}

function isStoredResponse(
    value: unknown,
): value is GardenMutationOperationStoredResponse {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        isStoredJson(value)
    );
}

function makeHarness(options: HarnessOptions = {}) {
    const accountId = 'account-1';
    const gardenId = 42;
    const blockName = options.blockName ?? 'Shade';
    const transaction: TestTransaction = { id: 'shared-transaction' };
    const calls: string[] = [];
    let gardenActive = true;
    let transactionActive = false;
    const blockData = [
        directoryBlock(1, 'Block_Grass', {
            price: 0,
            stackable: true,
            type: 'terrain',
        }),
        directoryBlock(2, blockName, {
            price: options.directoryPrice ?? 75,
            stackable: false,
        }),
    ];
    let nextBlockId = 1;
    let state: TestState = {
        balance: options.balance ?? 1_000,
        blocks: [
            {
                id: 'ground-1',
                name: 'Block_Grass',
                rotation: 0,
                variant: null,
            },
        ],
        debits: [],
        raisedBeds: [],
        receipts: new Map(),
        stacks: [{ blocks: ['ground-1'], positionX: 0, positionY: 0 }],
    };
    if (options.withCanopy) {
        const canopy = directoryBlock(3, 'Canopy');
        blockData.push({
            ...canopy,
            attributes: { ...canopy.attributes, spanWidth: 3, spanDepth: 2 },
        });
        state.blocks.push({
            id: 'canopy',
            name: 'Canopy',
            rotation: 0,
            variant: null,
        });
        state.stacks[0]?.blocks.push('canopy');
    }

    const dependencies: PurchaseGardenBlockDependencies<TestTransaction> = {
        bustScheduleCache: async () => {
            calls.push('cache-bust');
            if (options.failCacheBust) {
                throw new Error('Schedule cache unavailable');
            }
        },
        createAppearanceVariant: () => undefined,
        createGardenBlock: async (
            _gardenId,
            requestedBlockName,
            variant,
            receivedTransaction,
            paidSunflowers,
            rotation,
        ) => {
            assert.equal(receivedTransaction, transaction);
            const id = `placed-${nextBlockId.toString()}`;
            nextBlockId += 1;
            state.blocks.push({
                id,
                name: requestedBlockName,
                paidSunflowers,
                rotation: rotation ?? null,
                variant,
            });
            calls.push('create-block');
            return id;
        },
        createGardenStack: async (_gardenId, position, receivedTransaction) => {
            assert.equal(receivedTransaction, transaction);
            state.stacks.push({
                blocks: [],
                positionX: position.x,
                positionY: position.y,
            });
            calls.push('create-stack');
        },
        createRaisedBedInTransaction: async (input, receivedTransaction) => {
            assert.equal(receivedTransaction, transaction);
            state.raisedBeds.push({
                blockId: input.blockId,
                status: input.status,
            });
            calls.push('create-raised-bed');
            return state.raisedBeds.length;
        },
        debitSunflowers: async (
            _accountId,
            amount,
            reason,
            receivedTransaction,
        ) => {
            assert.equal(receivedTransaction, transaction);
            if (state.balance < amount) {
                throw new InsufficientSunflowersError(state.balance, amount);
            }
            state.balance -= amount;
            state.debits.push({ amount, reason });
            calls.push('debit');
            if (options.failAfterDebit) {
                throw new Error('Injected failure after debit');
            }
        },
        dependencyPreparationTimeoutMs: options.dependencyPreparationTimeoutMs,
        getBlockData: async () => {
            assert.equal(transactionActive, false);
            calls.push('directory');
            await options.beforeDirectoryResult?.();
            return blockData;
        },
        getGardenLocation: async (_gardenId, receivedTransaction) => {
            assert.equal(receivedTransaction, transaction);
            calls.push('location');
            return { lat: 45, lon: 16 };
        },
        getGardenMutationAuthorityForUpdate: async (
            _gardenId,
            receivedTransaction,
        ) => {
            assert.equal(receivedTransaction, transaction);
            calls.push('authority');
            return {
                accountId: options.gardenAccountId ?? accountId,
                id: gardenId,
                isDeleted: !gardenActive,
                isSandbox: options.sandbox ?? false,
            };
        },
        getGardenPlacementSnapshotForUpdate: async (
            _gardenId,
            receivedTransaction,
        ) => {
            assert.equal(receivedTransaction, transaction);
            calls.push('snapshot');
            if (!gardenActive) return null;
            return {
                garden: {
                    id: gardenId,
                    accountId: options.gardenAccountId ?? accountId,
                    isSandbox: options.sandbox ?? false,
                },
                blocks: state.blocks,
                stacks: state.stacks,
            };
        },
        isBlockPurchaseAvailableNow: () => options.availableNow ?? true,
        now: () => new Date('2026-08-30T23:00:00.000Z'),
        random: () => 0.25,
        resolveGardenBlockPlacement,
        updateGardenStack: async (_gardenId, stack, receivedTransaction) => {
            assert.equal(receivedTransaction, transaction);
            const target = state.stacks.find(
                (candidate) =>
                    candidate.positionX === stack.x &&
                    candidate.positionY === stack.y,
            );
            if (!target) throw new Error('Missing target stack');
            target.blocks = [...stack.blocks];
            calls.push('update-stack');
        },
        withAccountDeletionFenceTransaction: async (
            _accountId,
            callback,
            receivedTransaction,
        ) => {
            assert.equal(receivedTransaction, transaction);
            calls.push('deletion-fence');
            return callback(transaction);
        },
        withGardenMutationOperation: async (
            input,
            callback,
            receivedTransaction,
        ) => {
            assert.equal(receivedTransaction, transaction);
            calls.push('operation-receipt');
            const payloadHash = hashGardenMutationOperationPayload(
                input.payload,
            );
            const existing = state.receipts.get(input.operationId);
            if (existing) {
                if (
                    existing.kind !== input.kind ||
                    existing.payloadHash !== payloadHash
                ) {
                    throw new GardenMutationOperationConflictError(
                        input.gardenId,
                        input.operationId,
                    );
                }
                return {
                    replayed: true,
                    receipt: {
                        createdAt: new Date(),
                        gardenId: input.gardenId,
                        operationId: input.operationId,
                        ...existing,
                    },
                };
            }
            const mutation = await callback(transaction);
            const response = storedResponse(mutation.response);
            const receipt = {
                kind: input.kind,
                payloadHash,
                response,
            };
            state.receipts.set(input.operationId, receipt);
            return {
                replayed: false,
                receipt: {
                    createdAt: new Date(),
                    gardenId: input.gardenId,
                    operationId: input.operationId,
                    ...receipt,
                },
            };
        },
        withGardenPlacementTransaction: async (
            _gardenId,
            callback,
            receivedTransaction,
        ) => {
            assert.equal(receivedTransaction, transaction);
            calls.push('garden-lock');
            return callback(transaction);
        },
        withSunflowerAccountTransaction: async (_accountId, callback) => {
            const releaseTransactionClient =
                await options.acquireTransactionClient?.();
            calls.push('sunflower-lock');
            const before = cloneState(state);
            transactionActive = true;
            try {
                const result = await callback(transaction);
                calls.push('transaction-committed');
                return result;
            } catch (error) {
                state = before;
                throw error;
            } finally {
                transactionActive = false;
                releaseTransactionClient?.();
            }
        },
    };

    const service = createPurchaseGardenBlockService(dependencies);
    const command = (
        overrides: Partial<PurchaseGardenBlockCommand> = {},
    ): PurchaseGardenBlockCommand => ({
        accountId,
        blockName,
        expectedExistingBlocks: ['ground-1'],
        gardenId,
        operationId: 'purchase-1',
        position: { x: 0, y: 0 },
        ...overrides,
    });

    return {
        calls,
        command,
        service,
        softDeleteGarden: () => {
            gardenActive = false;
        },
        state: () => cloneState(state),
    };
}

describe('purchaseGardenBlock', () => {
    it('saves the default only for omitted rotations and preserves the original replay payload', async () => {
        for (const position of [undefined, { x: 0, y: 0 }]) {
            for (const rotation of position
                ? [undefined, 0, -1]
                : [undefined]) {
                const harness = makeHarness({ blockName: 'LemonadeStand' });
                const command = harness.command({
                    position,
                    rotation,
                    expectedExistingBlocks: undefined,
                });
                const result = await harness.service(command);
                assert.ok(result.ok);
                assert.equal(
                    harness.state().blocks.at(-1)?.rotation,
                    rotation ?? 2,
                );
                assert.deepEqual(await harness.service(command), {
                    ...result,
                    replayed: true,
                });
                if (position && rotation === undefined) {
                    const changed = await harness.service({
                        ...command,
                        rotation: 2,
                    });
                    assert.ok(!changed.ok);
                    assert.equal(changed.code, 'OPERATION_CONFLICT');
                }
                assert.equal(harness.state().debits.length, 1);
            }
        }
    });

    it('rejects tap and drag under an elevated 3 × 2 block before writing or charging', async () => {
        for (const rotation of [0, undefined]) {
            const harness = makeHarness({ withCanopy: true });
            const before = harness.state();
            const command = harness.command({
                expectedExistingBlocks: [],
                position: { x: 2, y: 1 },
                rotation,
            });

            const result = await harness.service(command);
            assert.ok(!result.ok);
            assert.equal(result.status, rotation === undefined ? 400 : 409);
            assert.equal(
                result.code,
                rotation === undefined
                    ? 'BLOCK_PLACEMENT_INVALID'
                    : 'ROTATED_BLOCK_PLACEMENT_REJECTED',
            );
            assert.match(result.error, /incompatible support/u);
            assert.deepEqual(harness.state(), before);
            assert.ok(!harness.calls.includes('create-stack'));
            assert.ok(!harness.calls.includes('debit'));

            const adjacent = await harness.service({
                ...command,
                position: { x: 3, y: 1 },
            });
            assert.ok(adjacent.ok);
            assert.deepEqual(adjacent.position, { x: 3, y: 1 });
            assert.equal(harness.state().debits.length, 1);
        }
    });

    it('rejects rotation without a position before preparing dependencies or acquiring locks', async () => {
        const harness = makeHarness();
        const before = harness.state();

        assert.deepEqual(
            await harness.service(
                harness.command({ position: undefined, rotation: 1 }),
            ),
            {
                ok: false,
                status: 400,
                code: 'BLOCK_PLACEMENT_INVALID',
                error: 'Garden block position is required with rotation',
            },
        );
        assert.deepEqual(harness.calls, []);
        assert.deepEqual(harness.state(), before);
    });

    it('purchases the decorative seed rack through ordinary block placement without a crop or resource reward', async () => {
        const harness = makeHarness({
            blockName: seedDryingRack.name,
            directoryPrice: seedDryingRack.sunflowers,
        });
        const result = await harness.service(harness.command());
        assert.equal(result.ok, true);
        assert.deepEqual(harness.calls, [
            'directory',
            'sunflower-lock',
            'deletion-fence',
            'garden-lock',
            'authority',
            'operation-receipt',
            'snapshot',
            'location',
            'create-block',
            'update-stack',
            'debit',
            'transaction-committed',
        ]);
        const state = harness.state();
        assert.equal(state.blocks.at(-1)?.name, seedDryingRack.name);
        assert.equal(state.balance, 1000 - seedDryingRack.sunflowers);
        assert.deepEqual(state.raisedBeds, []);
        assert.equal(state.debits.length, 1);
        assert.deepEqual(state.stacks[0].blocks, ['ground-1', 'placed-1']);
    });

    it('uses the global lock order and commits placement, raised-bed projection, debit, and receipt atomically', async () => {
        const harness = makeHarness({ blockName: 'Raised_Bed' });

        const result = await harness.service(harness.command());

        assert.deepEqual(result, {
            ok: true,
            blockId: 'placed-1',
            position: { x: 0, y: 0 },
            replayed: false,
            variant: null,
        });
        assert.deepEqual(harness.calls, [
            'directory',
            'sunflower-lock',
            'deletion-fence',
            'garden-lock',
            'authority',
            'operation-receipt',
            'snapshot',
            'location',
            'create-block',
            'update-stack',
            'create-raised-bed',
            'debit',
            'transaction-committed',
            'cache-bust',
        ]);
        const state = harness.state();
        assert.equal(state.balance, 925);
        assert.deepEqual(state.raisedBeds, [
            { blockId: 'placed-1', status: 'new' },
        ]);
        assert.deepEqual(state.debits, [
            {
                amount: 75,
                reason: 'gardenBlock:42:purchase:purchase-1',
            },
        ]);
        assert.equal(state.receipts.size, 1);
    });

    it('replays the exact response without duplicating placement or debit', async () => {
        const harness = makeHarness();
        const first = await harness.service(harness.command());
        harness.softDeleteGarden();
        const replay = await harness.service(harness.command());

        assert.equal(first.ok && first.replayed, false);
        assert.equal(replay.ok && replay.replayed, true);
        assert.deepEqual(
            replay.ok ? replay.blockId : null,
            first.ok ? first.blockId : null,
        );
        const state = harness.state();
        assert.equal(state.blocks.length, 2);
        assert.equal(state.debits.length, 1);
        assert.equal(state.receipts.size, 1);
        assert.equal(
            harness.calls.filter((call) => call === 'directory').length,
            2,
        );
        assert.equal(
            harness.calls.filter((call) => call === 'snapshot').length,
            1,
        );
        assert.equal(harness.calls.includes('cache-bust'), false);
    });

    it('resolves concurrent cold directory reads before acquiring pooled transactions', async () => {
        const requestCount = 10;
        let availableClients = requestCount;
        let bypassPool = false;
        const clientWaiters: Array<(release: () => void) => void> = [];
        const releaseClient = () => {
            if (bypassPool) return;
            const next = clientWaiters.shift();
            if (next) {
                next(releaseClient);
                return;
            }
            availableClients += 1;
        };
        const acquireClient = async () => {
            if (bypassPool) return () => {};
            if (availableClients > 0) {
                availableClients -= 1;
                return releaseClient;
            }
            return new Promise<() => void>((resolve) => {
                clientWaiters.push(resolve);
            });
        };
        const releaseBlockedClients = () => {
            bypassPool = true;
            for (const resolve of clientWaiters.splice(0)) {
                resolve(() => {});
            }
        };
        let releaseDirectory = () => {};
        const directoryGate = new Promise<void>((resolve) => {
            releaseDirectory = resolve;
        });
        let startedDirectoryReads = 0;
        let markAllDirectoryReadsStarted = () => {};
        const allDirectoryReadsStarted = new Promise<void>((resolve) => {
            markAllDirectoryReadsStarted = resolve;
        });
        const harnesses = Array.from({ length: requestCount }, () =>
            makeHarness({
                acquireTransactionClient: acquireClient,
                beforeDirectoryResult: async () => {
                    const releaseDirectoryClient = await acquireClient();
                    try {
                        startedDirectoryReads += 1;
                        if (startedDirectoryReads === requestCount) {
                            markAllDirectoryReadsStarted();
                        }
                        await directoryGate;
                    } finally {
                        releaseDirectoryClient();
                    }
                },
            }),
        );

        const pendingPurchases = harnesses.map((harness, index) =>
            harness.service(
                harness.command({
                    operationId: `cold-purchase-${index.toString()}`,
                }),
            ),
        );
        let orderingError: Error | undefined;
        let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
        try {
            await Promise.race([
                allDirectoryReadsStarted,
                new Promise<never>((_resolve, reject) => {
                    timeoutHandle = setTimeout(
                        () =>
                            reject(
                                new Error(
                                    'Cold directory reads did not all start before transaction acquisition.',
                                ),
                            ),
                        1_000,
                    );
                }),
            ]);

            assert.equal(availableClients, 0);
            for (const harness of harnesses) {
                assert.deepEqual(harness.calls, ['directory']);
                assert.equal(harness.calls.includes('sunflower-lock'), false);
            }
        } catch (error) {
            orderingError =
                error instanceof Error ? error : new Error(String(error));
        } finally {
            clearTimeout(timeoutHandle);
            if (orderingError) releaseBlockedClients();
            releaseDirectory();
        }

        const results = await Promise.all(pendingPurchases);
        if (orderingError) throw orderingError;
        assert.equal(
            results.every((result) => result.ok),
            true,
        );
        assert.equal(availableClients, requestCount);
    });

    it('replays a committed purchase when the cold directory read fails', async () => {
        let directoryUnavailable = false;
        const harness = makeHarness({
            beforeDirectoryResult: async () => {
                if (directoryUnavailable) {
                    throw new Error('Directory unavailable');
                }
            },
        });
        const first = await harness.service(harness.command());
        directoryUnavailable = true;

        const replay = await harness.service(harness.command());

        assert.equal(first.ok && first.replayed, false);
        assert.equal(replay.ok && replay.replayed, true);
        assert.equal(harness.state().debits.length, 1);
        assert.equal(
            harness.calls.filter((call) => call === 'directory').length,
            2,
        );
    });

    it('replays a committed purchase when the cold directory read stalls', async () => {
        let directoryPending = false;
        const harness = makeHarness({
            beforeDirectoryResult: () =>
                directoryPending
                    ? new Promise(() => undefined)
                    : Promise.resolve(),
            dependencyPreparationTimeoutMs: 5,
        });
        const first = await harness.service(harness.command());
        directoryPending = true;

        const replay = await harness.service(harness.command());

        assert.equal(first.ok && first.replayed, false);
        assert.equal(replay.ok && replay.replayed, true);
        assert.equal(harness.state().debits.length, 1);
        assert.equal(
            harness.calls.filter((call) => call === 'directory').length,
            2,
        );
    });

    it('returns a retryable directory failure without writing a new purchase when the cold read stalls', async () => {
        const harness = makeHarness({
            beforeDirectoryResult: () => new Promise(() => undefined),
            dependencyPreparationTimeoutMs: 5,
        });

        assert.deepEqual(await harness.service(harness.command()), {
            ok: false,
            code: 'BLOCK_DIRECTORY_UNAVAILABLE',
            error: 'Garden block directory data is unavailable',
            status: 503,
        });
        const state = harness.state();
        assert.equal(state.balance, 1_000);
        assert.equal(state.blocks.length, 1);
        assert.equal(state.debits.length, 0);
        assert.equal(state.raisedBeds.length, 0);
        assert.equal(state.receipts.size, 0);
        assert.equal(harness.calls.includes('create-block'), false);
        assert.equal(harness.calls.includes('debit'), false);
        assert.equal(harness.calls.includes('transaction-committed'), false);
    });

    it('denies a foreign account before consulting the operation receipt', async () => {
        const harness = makeHarness({
            beforeDirectoryResult: () => new Promise(() => undefined),
            dependencyPreparationTimeoutMs: 5,
            gardenAccountId: 'account-2',
        });

        assert.deepEqual(await harness.service(harness.command()), {
            ok: false,
            code: 'GARDEN_NOT_FOUND',
            error: 'Garden not found',
            status: 404,
        });
        assert.equal(harness.calls.includes('operation-receipt'), false);
        assert.equal(harness.calls.includes('snapshot'), false);
        assert.equal(harness.calls.includes('cache-bust'), false);
    });

    it('allows identical purchases when each explicit command has a different operation ID', async () => {
        const harness = makeHarness();
        const first = await harness.service(
            harness.command({
                expectedExistingBlocks: undefined,
                position: undefined,
            }),
        );
        const second = await harness.service(
            harness.command({
                expectedExistingBlocks: undefined,
                operationId: 'purchase-2',
                position: undefined,
            }),
        );

        assert.equal(first.ok, true);
        assert.equal(second.ok, true);
        const state = harness.state();
        assert.equal(state.blocks.length, 3);
        assert.equal(state.debits.length, 2);
        assert.equal(state.receipts.size, 2);
    });

    it('rejects same-garden operation ID payload reuse with a conflict', async () => {
        let directoryPending = false;
        const harness = makeHarness({
            beforeDirectoryResult: () =>
                directoryPending
                    ? new Promise(() => undefined)
                    : Promise.resolve(),
            dependencyPreparationTimeoutMs: 5,
        });
        assert.equal((await harness.service(harness.command())).ok, true);
        directoryPending = true;

        const conflict = await harness.service(
            harness.command({ position: { x: 1, y: 0 } }),
        );

        assert.equal(!conflict.ok && conflict.code, 'OPERATION_CONFLICT');
        assert.equal(!conflict.ok && conflict.status, 409);
        assert.equal(harness.state().debits.length, 1);
    });

    it('rolls every write back when a later debit step fails', async () => {
        const harness = makeHarness({
            blockName: 'Raised_Bed',
            failAfterDebit: true,
        });

        const result = await harness.service(harness.command());

        assert.equal(!result.ok && result.code, 'OPERATION_FAILED');
        const state = harness.state();
        assert.equal(state.balance, 1_000);
        assert.equal(state.blocks.length, 1);
        assert.equal(state.raisedBeds.length, 0);
        assert.equal(state.debits.length, 0);
        assert.equal(state.receipts.size, 0);
        assert.equal(harness.calls.includes('transaction-committed'), false);
        assert.equal(harness.calls.includes('cache-bust'), false);
    });

    it('keeps the committed purchase successful when post-commit cache invalidation fails', async (testContext) => {
        testContext.mock.method(console, 'error', () => undefined);
        const harness = makeHarness({
            blockName: 'Raised_Bed',
            failCacheBust: true,
        });

        const result = await harness.service(harness.command());

        assert.equal(result.ok, true);
        assert.deepEqual(harness.calls.slice(-2), [
            'transaction-committed',
            'cache-bust',
        ]);
        const state = harness.state();
        assert.equal(state.balance, 925);
        assert.equal(state.blocks.length, 2);
        assert.equal(state.raisedBeds.length, 1);
        assert.equal(state.debits.length, 1);
        assert.equal(state.receipts.size, 1);
    });

    it('records the debited price on the purchased block and 0 in sandboxes', async () => {
        const real = makeHarness({ directoryPrice: 64 });
        const sandbox = makeHarness({ directoryPrice: 64, sandbox: true });

        const realResult = await real.service(real.command());
        const sandboxResult = await sandbox.service(sandbox.command());

        assert.equal(realResult.ok && sandboxResult.ok, true);
        assert.equal(real.state().blocks.at(-1)?.paidSunflowers, 64);
        assert.deepEqual(
            real.state().debits.map((debit) => debit.amount),
            [64],
        );
        assert.equal(sandbox.state().blocks.at(-1)?.paidSunflowers, 0);
        assert.deepEqual(sandbox.state().debits, []);
    });

    it('keeps sandbox raised-bed purchases free while creating the isolated planting projection', async () => {
        const harness = makeHarness({
            availableNow: false,
            blockName: 'Raised_Bed',
            directoryPrice: 0,
            sandbox: true,
        });

        const result = await harness.service(harness.command());

        assert.equal(result.ok, true);
        assert.equal(harness.state().balance, 1_000);
        assert.equal(harness.state().debits.length, 0);
        assert.deepEqual(harness.state().raisedBeds, [
            { blockId: 'placed-1', status: 'new' },
        ]);
        assert.equal(harness.calls.includes('create-raised-bed'), true);
        assert.equal(harness.calls.includes('cache-bust'), true);
    });

    it('revalidates sale and night restrictions for normal gardens before writing', async () => {
        for (const [options, expectedCode] of [
            [{ directoryPrice: 0 }, 'BLOCK_NOT_FOR_SALE'],
            [{ availableNow: false }, 'BLOCK_NOT_PURCHASABLE_NOW'],
        ] as const) {
            const harness = makeHarness(options);

            const result = await harness.service(harness.command());

            assert.equal(!result.ok && result.code, expectedCode);
            const state = harness.state();
            assert.equal(state.blocks.length, 1);
            assert.equal(state.debits.length, 0);
            assert.equal(state.receipts.size, 0);
        }
    });

    it('refuses new purchases of the legacy corner stair alias even with a sale price', async () => {
        for (const sandbox of [false, true]) {
            const harness = makeHarness({
                blockName: 'Block_Stone_Stairs_Half',
                directoryPrice: 75,
                sandbox,
            });

            const result = await harness.service(harness.command());

            assert.equal(!result.ok && result.code, 'BLOCK_NOT_FOUND');
            const state = harness.state();
            assert.equal(state.blocks.length, 1);
            assert.equal(state.debits.length, 0);
            assert.equal(state.receipts.size, 0);
        }
    });

    it('returns insufficient balance without placement or receipt effects', async () => {
        const harness = makeHarness({ balance: 50, directoryPrice: 75 });

        const result = await harness.service(harness.command());

        assert.equal(!result.ok && result.code, 'INSUFFICIENT_SUNFLOWERS');
        const state = harness.state();
        assert.equal(state.balance, 50);
        assert.equal(state.blocks.length, 1);
        assert.equal(state.receipts.size, 0);
    });
});
