import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';
import {
    doesGardenLightInfluenceIntersectFrustum,
    resolveGardenLightBudget,
    selectActiveGardenLightKeys,
    selectSubmittedGardenLightKeys,
} from './gardenLightBudget';

describe('resolveGardenLightBudget', () => {
    it('keeps bounded light counts across quality tiers', () => {
        assert.equal(resolveGardenLightBudget('low'), 4);
        assert.equal(resolveGardenLightBudget('auto-constrained'), 4);
        assert.equal(resolveGardenLightBudget('medium'), 8);
        assert.equal(resolveGardenLightBudget('custom'), 8);
        assert.equal(resolveGardenLightBudget('high'), 20);
    });
});

it('keeps the five-lamp shader as the close-up camera culls two roof lanterns', () => {
    const candidates = ['pole', 'arch-1', 'arch-2', 'roof-1', 'roof-2'].map(
        (key) => ({
            key,
            influenceIntersectsFrustum: true,
            x: 0,
            y: 0,
            z: 0,
        }),
    );
    for (const inRange of [5, 4, 3]) {
        const lights = candidates.map((candidate, index) => ({
            ...candidate,
            influenceIntersectsFrustum: index < inRange,
        }));
        const active = selectActiveGardenLightKeys(lights, 8);
        const submitted = selectSubmittedGardenLightKeys(lights, 8, active);
        assert.equal(active.size, inRange);
        assert.equal(submitted.size, 5);
        for (const key of active) assert.ok(submitted.has(key));
    }
});

it('bounds inactive shader slots in a large garden and drops all slots in an empty view', () => {
    const candidates = Array.from({ length: 35 }, (_, index) => ({
        key: String(index),
        influenceIntersectsFrustum: false,
        x: 0,
        y: 0,
        z: 0,
    }));
    for (const budget of [4, 8, 20]) {
        for (let count = 0; count <= budget; count++) {
            const active = new Set(
                candidates
                    .slice(candidates.length - count)
                    .map((light) => light.key),
            );
            const submitted = selectSubmittedGardenLightKeys(
                candidates,
                budget,
                active,
            );
            assert.ok(submitted.size <= Math.min(count + 2, budget));
            if (!count) assert.equal(submitted.size, 0);
            for (const key of active) assert.ok(submitted.has(key));
        }
    }
});

describe('doesGardenLightInfluenceIntersectFrustum', () => {
    const frustum = new Frustum().setFromProjectionMatrix(new Matrix4());
    const influenceSphere = new Sphere();

    it('keeps an offscreen light eligible while its range reaches the frustum', () => {
        assert.equal(
            doesGardenLightInfluenceIntersectFrustum({
                distance: 0.6,
                frustum,
                influenceSphere,
                position: new Vector3(1.5, 0, 0),
            }),
            true,
        );
    });

    it('rejects a light only after its complete range leaves the frustum', () => {
        assert.equal(
            doesGardenLightInfluenceIntersectFrustum({
                distance: 0.4,
                frustum,
                influenceSphere,
                position: new Vector3(1.5, 0, 0),
            }),
            false,
        );
    });
});

describe('selectActiveGardenLightKeys', () => {
    it('selects the lights closest to the projected viewport center', () => {
        assert.deepEqual(
            [
                ...selectActiveGardenLightKeys(
                    [
                        {
                            influenceIntersectsFrustum: true,
                            key: 'edge',
                            x: 0.9,
                            y: 0.8,
                            z: 0,
                        },
                        {
                            influenceIntersectsFrustum: true,
                            key: 'center',
                            x: 0.05,
                            y: 0.05,
                            z: 0,
                        },
                        {
                            influenceIntersectsFrustum: true,
                            key: 'middle',
                            x: 0.4,
                            y: 0.2,
                            z: 0,
                        },
                    ],
                    2,
                ),
            ],
            ['center', 'middle'],
        );
    });

    it('excludes lights whose complete influence is outside the frustum', () => {
        assert.deepEqual(
            [
                ...selectActiveGardenLightKeys(
                    [
                        {
                            influenceIntersectsFrustum: true,
                            key: 'onscreen',
                            x: 0,
                            y: 0,
                            z: 0,
                        },
                        {
                            influenceIntersectsFrustum: true,
                            key: 'offscreen-in-range',
                            x: 1.21,
                            y: 0,
                            z: 0,
                        },
                        {
                            influenceIntersectsFrustum: false,
                            key: 'offscreen-out-of-range',
                            x: 1.3,
                            y: 0,
                            z: 0,
                        },
                    ],
                    3,
                ),
            ],
            ['onscreen', 'offscreen-in-range'],
        );
    });

    it('retains active offscreen lights until their influence leaves the frustum', () => {
        const lights = [
            {
                influenceIntersectsFrustum: true,
                key: 'retained',
                x: 2,
                y: 0,
                z: 0,
            },
            {
                influenceIntersectsFrustum: true,
                key: 'center',
                x: 0,
                y: 0,
                z: 0,
            },
        ];

        assert.deepEqual(
            [...selectActiveGardenLightKeys(lights, 1, new Set(['retained']))],
            ['retained'],
        );
        assert.deepEqual(
            [
                ...selectActiveGardenLightKeys(
                    [
                        { ...lights[0], influenceIntersectsFrustum: false },
                        lights[1],
                    ],
                    1,
                    new Set(['retained']),
                ),
            ],
            ['center'],
        );
    });

    it('uses stable keys to break equal projected-distance ties', () => {
        assert.deepEqual(
            [
                ...selectActiveGardenLightKeys(
                    [
                        {
                            influenceIntersectsFrustum: true,
                            key: 'z-light',
                            x: 0.25,
                            y: 0.25,
                            z: 0,
                        },
                        {
                            influenceIntersectsFrustum: true,
                            key: 'a-light',
                            x: -0.25,
                            y: -0.25,
                            z: 0,
                        },
                    ],
                    1,
                ),
            ],
            ['a-light'],
        );
    });
});
