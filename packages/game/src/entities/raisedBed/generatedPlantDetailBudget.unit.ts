import assert from 'node:assert/strict';
import test from 'node:test';
import {
    allocateGeneratedPlantDetailBudget,
    type GeneratedPlantDetailBudgetRequest,
    getGeneratedPlantDetailPolicy,
    HIGH_GENERATED_PLANT_DETAIL_INSTANCE_BUDGET,
    resolveLegacyGeneratedPlantDetailBudget,
} from './generatedPlantDetailBudget';

function nearRequest(
    raisedBedId: number,
    overrides: Partial<GeneratedPlantDetailBudgetRequest> = {},
): GeneratedPlantDetailBudgetRequest {
    return {
        instanceCount: HIGH_GENERATED_PLANT_DETAIL_INSTANCE_BUDGET,
        isInteracting: false,
        isSelected: false,
        projectedBenefit: 1,
        raisedBedId,
        requestedLod: 'near',
        wasAdmitted: false,
        ...overrides,
    };
}

function admittedRaisedBedIds(
    requests: readonly GeneratedPlantDetailBudgetRequest[],
) {
    return allocateGeneratedPlantDetailBudget(requests)
        .decisions.filter((decision) => decision.detailAdmitted)
        .map((decision) => decision.raisedBedId);
}

test('High admits one of three 179-instance requests atomically', () => {
    const allocation = allocateGeneratedPlantDetailBudget([
        nearRequest(1),
        nearRequest(2),
        nearRequest(3),
    ]);

    assert.deepEqual(
        admittedRaisedBedIds([nearRequest(1), nearRequest(2), nearRequest(3)]),
        [1],
    );
    assert.deepEqual(
        allocation.decisions.map((decision) => decision.resolvedLod),
        ['near', 'mid', 'mid'],
    );
    assert.deepEqual(allocation.stats, {
        admittedBedCount: 1,
        admittedInstanceCount: 179,
        demotedBedCount: 2,
        evictedBedCount: 0,
        instanceBudget: 179,
        overflowInstanceCount: 0,
        promotedBedCount: 1,
        releasedBedCount: 0,
        requestedBedCount: 3,
        requestedInstanceCount: 537,
        retainedBedCount: 0,
        usedBudgetInstanceCount: 179,
    });
});

test('selected raised-bed detail is pinned and reports explicit overflow', () => {
    const allocation = allocateGeneratedPlantDetailBudget([
        nearRequest(1, {
            instanceCount: 220,
            isSelected: true,
            projectedBenefit: 0,
        }),
        nearRequest(2, {
            instanceCount: 10,
            projectedBenefit: 100,
        }),
    ]);

    assert.deepEqual(
        admittedRaisedBedIds([
            nearRequest(1, {
                instanceCount: 220,
                isSelected: true,
                projectedBenefit: 0,
            }),
            nearRequest(2, {
                instanceCount: 10,
                projectedBenefit: 100,
            }),
        ]),
        [1],
    );
    assert.equal(allocation.stats.admittedInstanceCount, 220);
    assert.equal(allocation.stats.usedBudgetInstanceCount, 179);
    assert.equal(allocation.stats.overflowInstanceCount, 41);
});

test('offscreen, mid, and far beds do not consume the near-detail budget', () => {
    const allocation = allocateGeneratedPlantDetailBudget([
        nearRequest(1),
        nearRequest(2, {
            instanceCount: 1_000,
            requestedLod: 'far',
            wasAdmitted: true,
        }),
        nearRequest(3, {
            instanceCount: 1_000,
            requestedLod: 'mid',
        }),
    ]);

    assert.deepEqual(
        allocation.decisions.map((decision) => decision.resolvedLod),
        ['near', 'far', 'mid'],
    );
    assert.equal(allocation.stats.requestedBedCount, 1);
    assert.equal(allocation.stats.requestedInstanceCount, 179);
    assert.equal(allocation.stats.usedBudgetInstanceCount, 179);
    assert.equal(allocation.stats.releasedBedCount, 1);
});

test('interaction priority wins before projected benefit per instance', () => {
    const requests = [
        nearRequest(1, {
            isInteracting: true,
            projectedBenefit: 1,
        }),
        nearRequest(2, {
            projectedBenefit: 1_000,
        }),
    ];

    assert.deepEqual(admittedRaisedBedIds(requests), [1]);
});

test('incumbent hysteresis absorbs a small projected-score change', () => {
    const requests = [
        nearRequest(1, {
            projectedBenefit: 100,
            wasAdmitted: true,
        }),
        nearRequest(2, {
            projectedBenefit: 105,
        }),
    ];
    const allocation = allocateGeneratedPlantDetailBudget(requests);

    assert.deepEqual(admittedRaisedBedIds(requests), [1]);
    assert.equal(allocation.stats.retainedBedCount, 1);
    assert.equal(allocation.stats.promotedBedCount, 0);
});

test('stable raised-bed id breaks a complete ranking tie', () => {
    const requests = [nearRequest(9), nearRequest(4)];

    assert.deepEqual(admittedRaisedBedIds(requests), [4]);
});

test('an oversized field is rejected whole while a later field may fit', () => {
    const allocation = allocateGeneratedPlantDetailBudget([
        nearRequest(1, {
            instanceCount: 180,
            projectedBenefit: 18_000,
        }),
        nearRequest(2, {
            projectedBenefit: 1,
        }),
    ]);

    assert.deepEqual(
        allocation.decisions.map((decision) => ({
            detailAdmitted: decision.detailAdmitted,
            raisedBedId: decision.raisedBedId,
            resolvedLod: decision.resolvedLod,
        })),
        [
            {
                detailAdmitted: false,
                raisedBedId: 1,
                resolvedLod: 'mid',
            },
            {
                detailAdmitted: true,
                raisedBedId: 2,
                resolvedLod: 'near',
            },
        ],
    );
    assert.equal(allocation.stats.admittedInstanceCount, 179);
});

test('legacy admission requires the explicit profile query', () => {
    assert.equal(
        resolveLegacyGeneratedPlantDetailBudget('?foliageBudget=legacy'),
        true,
    );
    assert.equal(
        resolveLegacyGeneratedPlantDetailBudget('?foliageBudget=1'),
        false,
    );
    assert.equal(resolveLegacyGeneratedPlantDetailBudget(), false);
});

test('all quality tiers bound background detail and spend promotions in smaller steps', () => {
    const high = getGeneratedPlantDetailPolicy('high');
    const medium = getGeneratedPlantDetailPolicy('medium');
    const low = getGeneratedPlantDetailPolicy('low');
    assert.ok(high.instanceBudget > medium.instanceBudget);
    assert.ok(medium.instanceBudget > low.instanceBudget);
    assert.equal(getGeneratedPlantDetailPolicy('auto-constrained'), low);
    assert.equal(getGeneratedPlantDetailPolicy('custom'), medium);
    for (const tier of [high, medium, low]) {
        assert.ok(tier.promotionsPerFrame > 0);
        assert.ok(tier.promotionsPerFrame < tier.instanceBudget);
    }
});

test('a bed can mix detail levels and its admitted fields share one bed count', () => {
    const { decisions, stats } = allocateGeneratedPlantDetailBudget(
        [
            nearRequest(1, { instanceCount: 1, projectedBenefit: 100 }),
            nearRequest(1, { instanceCount: 1, projectedBenefit: 80 }),
            nearRequest(1, { instanceCount: 1, projectedBenefit: 1 }),
            nearRequest(1, { instanceCount: 1, requestedLod: 'far' }),
            nearRequest(2, {
                instanceCount: 1,
                projectedBenefit: 10,
                isInteracting: true,
            }),
        ],
        { instanceBudget: 3 },
    );
    assert.deepEqual(
        decisions.map((item) => item.resolvedLod),
        ['near', 'near', 'mid', 'far', 'near'],
    );
    assert.equal(stats.requestedBedCount, 2);
    assert.equal(stats.admittedBedCount, 2);
    assert.equal(stats.promotedBedCount, 2);
    assert.equal(stats.admittedInstanceCount, 3);
    assert.equal(stats.requestedInstanceCount, 4);
});

test('zooming out retains admitted fields and an idle camera resumes promotions', () => {
    let requests = Array.from({ length: 6 }, (_, i) =>
        nearRequest(1, { instanceCount: 1, projectedBenefit: 6 - i }),
    );
    for (const [promotionBudget, count, pending] of [
        [0, 0, true],
        [2, 2, true],
        [0, 2, true],
        [2, 4, true],
        [2, 5, false],
        [2, 5, false],
    ] as const) {
        const { decisions, stats, hasPendingPromotions } =
            allocateGeneratedPlantDetailBudget(requests, {
                instanceBudget: 5,
                promotionBudget,
            });
        assert.equal(stats.admittedInstanceCount, count);
        assert.equal(hasPendingPromotions, pending);
        assert.equal(
            stats.promotedBedCount,
            count === 2 && promotionBudget > 0 ? 1 : 0,
        );
        requests = requests.map((request, index) => ({
            ...request,
            wasAdmitted: decisions[index].detailAdmitted,
        }));
    }
});

test('a pending promotion reserves its place so lower-ranked fields do not flash into geometry', () => {
    const allocation = allocateGeneratedPlantDetailBudget(
        [
            nearRequest(1, { instanceCount: 1, projectedBenefit: 100 }),
            nearRequest(2, { instanceCount: 4, projectedBenefit: 200 }),
            nearRequest(3, { instanceCount: 1, projectedBenefit: 10 }),
        ],
        { instanceBudget: 5, promotionBudget: 2 },
    );
    assert.equal(allocation.hasPendingPromotions, true);
    assert.deepEqual(
        allocation.decisions.map((decision) => decision.resolvedLod),
        ['near', 'mid', 'mid'],
    );
});

test('a dense field advances alone without starving, while selected close-ups bypass throttling', () => {
    const dense = nearRequest(1, { instanceCount: 36, projectedBenefit: 3600 });
    const sparse = nearRequest(1, { instanceCount: 4, projectedBenefit: 4 });
    const a = allocateGeneratedPlantDetailBudget([dense, sparse], {
        instanceBudget: 48,
        promotionBudget: 4,
    });
    assert.equal(a.stats.admittedInstanceCount, 36);
    assert.equal(a.hasPendingPromotions, true);
    const b = allocateGeneratedPlantDetailBudget(
        [{ ...dense, wasAdmitted: true }, sparse],
        { instanceBudget: 48, promotionBudget: 4 },
    );
    assert.equal(b.stats.admittedInstanceCount, 40);
    assert.equal(b.hasPendingPromotions, false);
    const selected = allocateGeneratedPlantDetailBudget(
        [
            { ...dense, isSelected: true },
            { ...sparse, isSelected: true },
        ],
        { instanceBudget: 12, promotionBudget: 0 },
    );
    assert.equal(selected.stats.admittedInstanceCount, 40);
    assert.equal(selected.stats.overflowInstanceCount, 28);
    assert.equal(selected.hasPendingPromotions, false);
});
