import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import {
    Box3,
    Color,
    InstancedBufferGeometry,
    Mesh,
    MeshStandardMaterial,
    Vector3,
} from 'three';
import { useAutumnSources } from '../src/scene/AutumnSources';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import { seasonalRoles } from '../src/scene/seasonalRoles';
import { useGameState } from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';
import {
    countAutumnRainDrops,
    countDecorationOverlays,
} from './autumnDecorationProbe';
import type { AutumnShrubReviewCase } from './autumnShrubReviewCases';

export function SeasonalMapleProbe({
    ready,
    onReady,
    scenario,
    date,
    dense,
}: {
    ready: boolean;
    onReady: (data: string) => void;
    scenario: AutumnShrubReviewCase;
    date: Date;
    dense: boolean;
}) {
    const { scene, camera, size, gl } = useThree();
    const sources = useAutumnSources();
    const { materials, nodes } = useGameGLTF('SeasonalMaple');
    const bush = useGameGLTF('Bush');
    const clock = useGameState((state) => state.freezeTime);
    const snowCoverage = useGameState((state) => state.snowCoverage);
    const frameCosts = useRef<{ draws: number; triangles: number }[]>([]);
    useSceneTimeInvalidation('test:shrub-ready', !ready);
    useLayoutEffect(() => {
        camera.lookAt(-0.4, 0.65, -0.4);
        camera.updateProjectionMatrix();
    }, [camera]);
    useFrame(() => {
        if (ready || clock?.getTime() !== date.getTime()) return;
        const rainDrops = countAutumnRainDrops(scene);
        if (scenario === 'rain' && !rainDrops) return;
        if (dense) {
            // The first loaded frame includes shadow-map construction. Keep
            // that peak as well as a sample after the scene has settled.
            // React can take another frame to commit the ready report.
            if (frameCosts.current.length === 20) return;
            frameCosts.current.push({
                draws: gl.info.render.calls,
                triangles: gl.info.render.triangles,
            });
            if (frameCosts.current.length < 20) return;
        }
        scene.updateMatrixWorld(true);
        const shrubs = ['shrub-ground', 'shrub-table', 'shrub-disabled'].map(
            (id) => {
                const root = scene.getObjectByName(`SeasonalMaple:${id}`);
                if (!root) throw new Error(`Missing shrub ${id}`);
                const bounds = new Box3().setFromObject(root);
                const point = root
                    .localToWorld(new Vector3(0, 0.12, 0))
                    .project(camera);
                const foliage: {
                    name: string;
                    color: string;
                    pinkVertices: number;
                    leafShades: number;
                    greenLeaves: number;
                    triangles: number;
                    materialId: string;
                }[] = [];
                root.traverse((node) => {
                    if (
                        node instanceof Mesh &&
                        node.material instanceof MeshStandardMaterial &&
                        node.name !== 'SeasonalMaple_Wood'
                    ) {
                        const colors = node.geometry.getAttribute('color');
                        const pink = new Color(
                            seasonalRoles.blossomPink.albedo,
                        ).getHex();
                        const color = new Color();
                        const shades = new Set<number>();
                        let pinkVertices = 0;
                        let greenLeaves = 0;
                        for (let i = 0; i < colors.count; i++) {
                            color.fromBufferAttribute(colors, i);
                            if (color.getHex() === pink) pinkVertices++;
                            if (color.g > color.r && color.g > color.b)
                                greenLeaves++;
                            shades.add(color.getHex());
                        }
                        foliage.push({
                            name: node.name,
                            color: `#${node.material.color.getHexString()}`,
                            pinkVertices,
                            leafShades: shades.size,
                            greenLeaves: greenLeaves / colors.count,
                            triangles:
                                (node.geometry.index?.count ??
                                    node.geometry.getAttribute('position')
                                        .count) / 3,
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
        const legacyBushColors: string[] = [];
        scene.getObjectByName('review:legacy-bush')?.traverse((node) => {
            if (
                node instanceof Mesh &&
                node.material instanceof MeshStandardMaterial
            )
                legacyBushColors.push(node.material.color.getHexString());
        });
        onReady(
            JSON.stringify({
                shrubs,
                rainDrops,
                sourceIds: sources.map((source) => source.id),
                frameCosts: frameCosts.current,
                leaves: (() => {
                    let count = 0;
                    scene.traverse((node) => {
                        if (
                            node instanceof Mesh &&
                            node.geometry instanceof InstancedBufferGeometry &&
                            node.name === 'Weather:AutumnLeaves'
                        )
                            count += node.geometry.instanceCount;
                    });
                    return count;
                })(),
                date: clock.toISOString(),
                legacyBushColors,
                cached: {
                    leafColor:
                        materials[
                            'Material.SeasonalMaple.Leaves'
                        ].color.getHexString(),
                    hasVertexColors: Boolean(
                        nodes.SeasonalMaple_Full.geometry.getAttribute('color'),
                    ),
                    bush: bush.materials[
                        'Material.ColorPaletteMain'
                    ].color.getHexString(),
                },
            }),
        );
    });
    return null;
}
