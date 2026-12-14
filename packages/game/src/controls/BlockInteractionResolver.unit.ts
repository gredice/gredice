import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    BoxGeometry,
    BufferGeometry,
    Float32BufferAttribute,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    Object3D,
    PlaneGeometry,
    Ray,
    Vector3,
} from 'three';
import {
    createRaisedBedPlantShadowProxyGeometry,
    createRaisedBedPlantShadowProxyMaterial,
    GENERATED_PLANT_SHADOW_LAYER,
} from '../entities/raisedBed/plantShadowProxy';
import {
    type BlockInteractionLayerTarget,
    blockInteractionPassthroughUserDataKey,
    getBlockInteractionHitboxCenter,
    getBlockInteractionLayerBounds,
    getBlockInteractionRotatedHitboxFootprint,
    hasCloserNonLayerIntersection,
    resolveBlockInteractionLayerTarget,
    resolveVisibleBlockSurfaceCell,
} from './BlockInteractionResolver';

function createTarget(
    overrides: Partial<BlockInteractionLayerTarget> & {
        key: string;
        position?: { x: number; z: number };
    },
): BlockInteractionLayerTarget {
    const position = overrides.position ?? { x: 0, z: 0 };
    const block = overrides.block ?? {
        id: overrides.key,
        name: 'Block_Grass',
        rotation: 0,
    };

    return {
        block,
        blockIndex: overrides.blockIndex ?? 0,
        hitbox: overrides.hitbox ?? {
            depth: 1,
            height: 0.5,
            width: 1,
        },
        key: overrides.key,
        stack: overrides.stack ?? {
            blocks: [block],
            position: new Vector3(position.x, 0, position.z),
        },
        stackHeight: overrides.stackHeight ?? 0,
    };
}

describe('resolveBlockInteractionLayerTarget', () => {
    it('selects the nearest hitbox when a ray intersects overlapping targets', () => {
        const nearTarget = createTarget({
            key: 'near',
            position: { x: -1, z: 0 },
        });
        const farTarget = createTarget({
            key: 'far',
            position: { x: 1, z: 0 },
        });
        const ray = new Ray(new Vector3(-5, 0.25, 0), new Vector3(1, 0, 0));

        const resolved = resolveBlockInteractionLayerTarget(
            [farTarget, nearTarget],
            ray,
        );

        assert.equal(resolved?.target.key, 'near');
        assert.deepEqual(resolved?.hitPoint.toArray(), [-1.5, 0.25, 0]);
    });

    it('uses rotated hitbox footprints for non-square blocks', () => {
        const rotatedTarget = createTarget({
            block: {
                id: 'rotated',
                name: 'Raised_Bed',
                rotation: 1,
            },
            hitbox: {
                depth: 1.6,
                height: 0.5,
                width: 0.4,
            },
            key: 'rotated',
        });
        const ray = new Ray(new Vector3(0.6, 0.25, -1), new Vector3(0, 0, 1));

        assert.deepEqual(
            getBlockInteractionRotatedHitboxFootprint(rotatedTarget),
            {
                depth: 0.4,
                width: 1.6,
            },
        );
        assert.equal(
            resolveBlockInteractionLayerTarget([rotatedTarget], ray)?.target
                .key,
            'rotated',
        );
    });

    it('uses a centered full-tile hitbox for corner stairs and the legacy alias', () => {
        for (const name of [
            'Block_Stone_Stairs_Corner',
            'Block_Polished_Stone_Stairs_Corner',
            'Block_Stone_Stairs_Half',
        ]) {
            for (const rotation of [0, 1, 2, 3]) {
                const cornerStair = createTarget({
                    block: { id: name, name, rotation },
                    hitbox: {
                        depth: name.endsWith('_Half') ? 0.5 : 1,
                        height: 0.4,
                        width: 1,
                    },
                    key: `${name}:${rotation}`,
                });
                const ray = new Ray(
                    new Vector3(-2, 0.2, 0.45),
                    new Vector3(1, 0, 0),
                );

                assert.deepEqual(getBlockInteractionHitboxCenter(cornerStair), {
                    x: 0,
                    z: 0,
                });
                assert.deepEqual(
                    getBlockInteractionRotatedHitboxFootprint(cornerStair),
                    { depth: 1, width: 1 },
                );
                assert.equal(
                    resolveBlockInteractionLayerTarget([cornerStair], ray)
                        ?.target.key,
                    `${name}:${rotation}`,
                );
            }
        }
    });

    it('respects stack height when resolving vertical hitbox bounds', () => {
        const upperTarget = createTarget({
            key: 'upper',
            stackHeight: 1,
        });
        const lowRay = new Ray(new Vector3(-2, 0.5, 0), new Vector3(1, 0, 0));
        const upperRay = new Ray(new Vector3(-2, 1.2, 0), new Vector3(1, 0, 0));

        assert.equal(
            resolveBlockInteractionLayerTarget([upperTarget], lowRay),
            null,
        );
        assert.equal(
            resolveBlockInteractionLayerTarget([upperTarget], upperRay)?.target
                .key,
            'upper',
        );
    });

    it('selects a lower stacked target when the ray hits below the top block', () => {
        const lowerTarget = createTarget({
            key: 'grass',
            stackHeight: 0,
            hitbox: {
                depth: 1,
                height: 0.4,
                width: 1,
            },
        });
        const upperTarget = createTarget({
            key: 'tree',
            stackHeight: 0.4,
            hitbox: {
                depth: 1.43,
                height: 2.38,
                width: 1.36,
            },
        });
        const lowerRay = new Ray(new Vector3(-2, 0.2, 0), new Vector3(1, 0, 0));

        assert.equal(
            resolveBlockInteractionLayerTarget(
                [lowerTarget, upperTarget],
                lowerRay,
            )?.target.key,
            'grass',
        );
    });

    it('returns null when the ray does not intersect a data hitbox', () => {
        const target = createTarget({ key: 'missed' });
        const ray = new Ray(new Vector3(-2, 0.25, 2), new Vector3(1, 0, 0));

        assert.equal(resolveBlockInteractionLayerTarget([target], ray), null);
    });

    it('builds a three-dimensional receiver bound for tall hitboxes', () => {
        const target = createTarget({
            hitbox: {
                depth: 1.43,
                height: 2.38,
                width: 1.36,
            },
            key: 'tree',
            stackHeight: 0.4,
        });

        const bounds = getBlockInteractionLayerBounds([target]);

        assert.deepEqual(
            {
                ...bounds,
                centerY: Number(bounds.centerY.toFixed(2)),
                width: Number(bounds.width.toFixed(2)),
            },
            {
                centerX: 0,
                centerY: 1.59,
                centerZ: 0,
                depth: 1.53,
                height: 2.48,
                width: 1.46,
            },
        );
    });
});

describe('hasCloserNonLayerIntersection', () => {
    it('lets a pickup above shoreline water receive the tap without losing the water edit target', () => {
        const layerObject = new Object3D();
        const pickup = new Object3D();
        const ray = new Ray(
            new Vector3(1.1, 3, 1.1),
            new Vector3(-1, -2, -1).normalize(),
        );

        for (const [name, support, aboveWater] of [
            ['Block_Water', 'Block_Grass_Angle', true],
            ['Block_Swamp_Water', 'Block_Grass_Corner', true],
            ['Block_Water', 'Block_Grass', false],
            ['Block_Grass', 'Block_Grass_Angle', false],
        ] as const) {
            const block = { id: 'top', name, rotation: 0 };
            const target = createTarget({
                key: 'top',
                block,
                blockIndex: 1,
                stack: {
                    position: new Vector3(),
                    blocks: [{ id: 'base', name: support, rotation: 0 }, block],
                },
                stackHeight: 0.8,
                hitbox: { width: 1, height: 0.4, depth: 1 },
            });
            const resolved = resolveBlockInteractionLayerTarget([target], ray);
            assert.ok(resolved);
            assert.equal(resolved.target, target);
            const layer = {
                object: layerObject,
                distance: ray.origin.distanceTo(resolved.hitPoint),
            };
            const isInFront = (height?: number) =>
                hasCloserNonLayerIntersection({
                    intersections:
                        height === undefined
                            ? [layer]
                            : [
                                  layer,
                                  {
                                      object: pickup,
                                      distance:
                                          (height - ray.origin.y) /
                                          ray.direction.y,
                                  },
                              ],
                    layerObject,
                    ray,
                    resolvedHitPoint: resolved.hitPoint,
                    resolvedTarget: resolved.target,
                });

            // The edit box goes up to 1.2 even where water fills a slope
            // below 0.8. A reward in that gap is in front of the surface.
            assert.equal(isInFront(0.9), aboveWater);
            assert.equal(isInFront(0.75), aboveWater);
            assert.equal(isInFront(0.73), false);
            assert.equal(isInFront(0.6), false);
            assert.equal(isInFront(), false);
        }
    });

    it('detects a foreground object closer than the resolved layer target', () => {
        const layerObject = new Object3D();
        const foregroundObject = new Object3D();
        const ray = new Ray(new Vector3(0, 0, 0), new Vector3(0, 0, 1));

        assert.equal(
            hasCloserNonLayerIntersection({
                intersections: [
                    {
                        distance: 1,
                        object: layerObject,
                    },
                    {
                        distance: 2,
                        object: foregroundObject,
                    },
                ],
                layerObject,
                ray,
                resolvedHitPoint: new Vector3(0, 0, 3),
            }),
            true,
        );
    });

    it('ignores the layer receiver and farther intersections', () => {
        const layerObject = new Object3D();
        const backgroundObject = new Object3D();
        const ray = new Ray(new Vector3(0, 0, 0), new Vector3(0, 0, 1));

        assert.equal(
            hasCloserNonLayerIntersection({
                intersections: [
                    {
                        distance: 1,
                        object: layerObject,
                    },
                    {
                        distance: 4,
                        object: backgroundObject,
                    },
                ],
                layerObject,
                ray,
                resolvedHitPoint: new Vector3(0, 0, 3),
            }),
            false,
        );
    });

    it('ignores a closer generated visual marked as interaction pass-through', () => {
        const layerObject = new Object3D();
        const visualRoot = new Object3D();
        const generatedLeaf = new Object3D();
        const ray = new Ray(new Vector3(0, 0, 0), new Vector3(0, 0, 1));
        visualRoot.userData[blockInteractionPassthroughUserDataKey] = true;
        visualRoot.add(generatedLeaf);

        assert.equal(
            hasCloserNonLayerIntersection({
                intersections: [
                    {
                        distance: 1,
                        object: generatedLeaf,
                    },
                ],
                layerObject,
                ray,
                resolvedHitPoint: new Vector3(0, 0, 3),
            }),
            false,
        );
    });
});

describe('visible block surfaces for tap placement', () => {
    it('keeps a +X side-face hit inside the struck block cell', () => {
        const root = new Object3D();
        const block = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
        root.add(block);
        root.updateMatrixWorld(true);
        const ray = new Ray(new Vector3(3, 0, 0), new Vector3(-1, 0, 0));

        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 0,
            z: 0,
        });
    });

    it('keeps an oblique top-face hit near a cell edge in the struck cell', () => {
        const root = new Object3D();
        const stacked = new InstancedMesh(
            new BoxGeometry(1, 0.5, 1),
            new MeshBasicMaterial(),
            1,
        );
        stacked.setMatrixAt(0, new Matrix4().makeTranslation(0, 0.75, 0));
        root.add(stacked);
        root.updateMatrixWorld(true);
        const direction = new Vector3(1, -1, 0).normalize();
        const hit = new Vector3(0.49995, 1, 0);
        const ray = new Ray(
            hit.clone().addScaledVector(direction, -2),
            direction,
        );

        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 0,
            z: 0,
        });
    });

    it('keeps an oblique ramp hit near a cell edge in the struck cell', () => {
        const root = new Object3D();
        const slope = Math.atan(0.5);
        const ramp = new Mesh(
            new PlaneGeometry(1 / Math.cos(slope), 1)
                .rotateX(-Math.PI / 2)
                .rotateZ(slope),
            new MeshBasicMaterial(),
        );
        ramp.position.y = 0.25;
        root.add(ramp);
        root.updateMatrixWorld(true);
        const direction = new Vector3(1, -1, 0).normalize();
        const hit = new Vector3(0.49995, 0.25 + 0.49995 * 0.5, 0);
        const ray = new Ray(
            hit.clone().addScaledVector(direction, -2),
            direction,
        );

        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 0,
            z: 0,
        });
    });

    it('picks the visible block behind a fully transparent mesh', () => {
        const root = new Object3D();
        const box = new BoxGeometry();
        const hidden = new Mesh(
            box,
            new MeshBasicMaterial({ opacity: 0, transparent: true }),
        );
        const visible = new Mesh(box, new MeshBasicMaterial());
        hidden.position.x = 2;
        root.add(hidden, visible);
        root.updateMatrixWorld(true);
        const ray = new Ray(new Vector3(4, 0, 0), new Vector3(-1, 0, 0));

        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 0,
            z: 0,
        });
    });

    it('picks through the raised-bed plant shadow proxy', () => {
        const root = new Object3D();
        const shadowProxy = new InstancedMesh(
            createRaisedBedPlantShadowProxyGeometry(),
            createRaisedBedPlantShadowProxyMaterial(),
            1,
        );
        shadowProxy.layers.set(GENERATED_PLANT_SHADOW_LAYER);
        shadowProxy.setMatrixAt(0, new Matrix4().makeTranslation(2, 0, 0));
        const block = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
        root.add(shadowProxy, block);
        root.updateMatrixWorld(true);
        const ray = new Ray(new Vector3(4, 0.25, 0), new Vector3(-1, 0, 0));

        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 0,
            z: 0,
        });
    });

    it('picks the hit cell of an offset multi-cell model', () => {
        const root = new Object3D();
        const stand = new InstancedMesh(
            new BoxGeometry(3, 1, 2),
            new MeshBasicMaterial(),
            1,
        );
        stand.setMatrixAt(0, new Matrix4().makeTranslation(1, 0.5, 0.5));
        root.add(stand);
        root.updateMatrixWorld(true);
        const ray = new Ray(new Vector3(1.2, 4, 0.8), new Vector3(0, -1, 0));

        assert.equal(
            resolveBlockInteractionLayerTarget(
                [createTarget({ key: 'stand' })],
                ray,
            ),
            null,
        );
        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 1,
            z: 1,
        });
    });

    it('uses the nearer stacked surface when the lower one intersects a different cell', () => {
        const root = new Object3D();
        const material = new MeshBasicMaterial();
        const lower = new Mesh(new BoxGeometry(1, 0.5, 1), material);
        const upper = new Mesh(new BoxGeometry(3, 1, 1), material);
        lower.position.set(0, 0.25, 0);
        upper.position.set(1, 1, 0);
        root.add(lower, upper);
        root.updateMatrixWorld(true);
        const ray = new Ray(
            new Vector3(2, 3.4, 0),
            new Vector3(-1, -2, 0).normalize(),
        );
        const lowerTarget = createTarget({ key: 'lower' });
        const upperTarget = createTarget({ key: 'upper', stackHeight: 0.5 });

        assert.equal(
            resolveBlockInteractionLayerTarget([lowerTarget, upperTarget], ray)
                ?.target,
            lowerTarget,
        );
        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, ray), {
            x: 1,
            z: 0,
        });
    });

    it('leaves the empty corner of an island cell to the ground plane', () => {
        const root = new Object3D();
        const geometry = new BufferGeometry();
        geometry.setAttribute(
            'position',
            new Float32BufferAttribute(
                [-0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5],
                3,
            ),
        );
        root.add(new Mesh(geometry, new MeshBasicMaterial()));
        root.updateMatrixWorld(true);
        const emptyCorner = new Ray(
            new Vector3(0.35, 3, 0.35),
            new Vector3(0, -1, 0),
        );
        const visibleCorner = new Ray(
            new Vector3(-0.3, 3, -0.3),
            new Vector3(0, -1, 0),
        );

        assert.ok(
            resolveBlockInteractionLayerTarget(
                [createTarget({ key: 'corner' })],
                emptyCorner,
            ),
        );
        assert.equal(resolveVisibleBlockSurfaceCell(root, emptyCorner), null);
        assert.deepEqual(resolveVisibleBlockSurfaceCell(root, visibleCorner), {
            x: 0,
            z: 0,
        });
    });
});
