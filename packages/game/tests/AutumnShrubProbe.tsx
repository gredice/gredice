import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import { useGameState } from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';
import {
    countAutumnRainDrops,
    countDecorationOverlays,
} from './autumnDecorationProbe';
import type { AutumnShrubReviewCase } from './autumnShrubReviewCases';

export function AutumnShrubProbe({
    ready,
    onReady,
    scenario,
    date,
}: {
    ready: boolean;
    onReady: (data: string) => void;
    scenario: AutumnShrubReviewCase;
    date: Date;
}) {
    const { scene, camera, size } = useThree();
    const { materials, nodes } = useGameGLTF('AutumnShrub');
    const bush = useGameGLTF('Bush');
    const clock = useGameState((state) => state.freezeTime);
    const snowCoverage = useGameState((state) => state.snowCoverage);
    useSceneTimeInvalidation('test:shrub-ready', !ready);
    useLayoutEffect(() => {
        camera.lookAt(-0.4, 0.65, -0.4);
        camera.updateProjectionMatrix();
    }, [camera]);
    useFrame(() => {
        if (ready || clock?.getTime() !== date.getTime()) return;
        const rainDrops = countAutumnRainDrops(scene);
        if (scenario === 'rain' && !rainDrops) return;
        scene.updateMatrixWorld(true);
        const shrubs = ['shrub-ground', 'shrub-table', 'shrub-disabled'].map(
            (id) => {
                const root = scene.getObjectByName(`AutumnShrub:${id}`);
                if (!root) throw new Error(`Missing shrub ${id}`);
                const bounds = new Box3().setFromObject(root);
                const point = root
                    .localToWorld(new Vector3(0, 0.12, 0))
                    .project(camera);
                const foliage: {
                    name: string;
                    color: string;
                    materialId: string;
                }[] = [];
                root.traverse((node) => {
                    if (
                        node instanceof Mesh &&
                        node.material instanceof MeshStandardMaterial &&
                        node.name !== 'AutumnShrub_Wood'
                    ) {
                        foliage.push({
                            name: node.name,
                            color: `#${node.material.color.getHexString()}`,
                            materialId: node.material.uuid,
                        });
                    }
                });
                return {
                    id,
                    stage: root.userData.canopyStage,
                    foliage,
                    ...countDecorationOverlays(root),
                    rotation: root.rotation.y,
                    minY: bounds.min.y,
                    height: bounds.max.y - bounds.min.y,
                    width: bounds.max.x - bounds.min.x,
                    depth: bounds.max.z - bounds.min.z,
                    x: ((point.x + 1) * size.width) / 2,
                    y: ((1 - point.y) * size.height) / 2,
                };
            },
        );
        if (scenario === 'snow' && shrubs[0].snow === 0) return;
        if (scenario === 'disabled' && snowCoverage !== 0) return;
        const legacyBush = scene.getObjectByName('review:legacy-bush');
        const canopy = legacyBush?.getObjectByName(
            'Autumn:BushCanopy:legacy-bush',
        );
        if (!legacyBush || !(canopy instanceof Mesh))
            throw new Error('Missing reference bush canopy');
        // The smooth crown keeps the model's positions, followed in spring
        // by whole flowers. Compare the surface itself to identify its stage.
        const position = canopy.geometry.attributes.position;
        const flowerSize =
            bush.nodes.Bush_Blossom.geometry.attributes.position.count;
        const legacyBushStage = Object.entries({
            full: bush.nodes.Bush_1_1,
            thinning: bush.nodes.Bush_AutumnThinning,
            sparse: bush.nodes.Bush_AutumnSparse,
        }).find(([, node]) => {
            const base = node.geometry.attributes.position;
            const extra = position.count - base.count;
            return (
                extra >= 0 &&
                extra % flowerSize === 0 &&
                base.array.every((value, i) => value === position.array[i])
            );
        })?.[0];
        const legacyBushColors: string[] = [];
        legacyBush.traverse((node) => {
            if (
                node instanceof Mesh &&
                node.material instanceof MeshStandardMaterial
            )
                legacyBushColors.push(node.material.color.getHexString());
        });
        onReady(
            JSON.stringify({
                rainDrops,
                shrubs,
                date: clock.toISOString(),
                legacyBushStage,
                legacyBushColors,
                cached: {
                    gold: materials[
                        'Material.AutumnShrub.Gold'
                    ].color.getHexString(),
                    russet: materials[
                        'Material.AutumnShrub.Russet'
                    ].color.getHexString(),
                    goldHasVertexColors: Boolean(
                        nodes.AutumnShrub_FullGold.geometry.getAttribute(
                            'color',
                        ),
                    ),
                    bush: bush.materials[
                        'Material.ColorPaletteMain'
                    ].color.getHexString(),
                    bushBranches:
                        bush.materials[
                            'Material.BushBranches'
                        ].color.getHexString(),
                },
            }),
        );
    });
    return null;
}
