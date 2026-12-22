import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import {
    Color,
    InstancedBufferGeometry,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    Vector3,
} from 'three';
import { autumnPartLeafSurfaces } from '../src/entities/helpers/autumnLeafSurfaces';
import { sampleAutumnLeaf } from '../src/scene/autumnLeafMotion';
import { bushTextureColor } from '../src/scene/bushFoliage';
import { readGameProfileMetadata } from '../src/scene/gameProfileMetadata';
import {
    useSceneTimeInvalidation,
    useSceneTimeUniform,
} from '../src/scene/SceneTime';

function foliageColors(mesh: Mesh, material: MeshStandardMaterial) {
    const colors = mesh.geometry.getAttribute('color');
    const positions = mesh.geometry.getAttribute('position');
    if (!material.vertexColors || !colors) return material.color.getHexString();
    let bottom = 0;
    let top = 0;
    for (let index = 1; index < positions.count; index++) {
        if (positions.getY(index) < positions.getY(bottom)) bottom = index;
        if (positions.getY(index) > positions.getY(top)) top = index;
    }
    return [bottom, top]
        .map((index) =>
            new Color()
                .fromBufferAttribute(colors, index)
                .multiply(material.color)
                .multiply(
                    material.map && mesh.name.includes('Bush')
                        ? bushTextureColor
                        : new Color('white'),
                )
                .getHexString(),
        )
        .join('-');
}

// On green crowns a folded leaf starts darker at the root than along the
// rim. The smooth mesh has one colour across its surface. Sample the first
// blade so appended spring flowers cannot supply that contrast.
function hasLeafShading(mesh: Mesh) {
    const colors = mesh.geometry.getAttribute('color');
    return colors && colors.getY(1) > colors.getY(0) * 1.5;
}

export function AutumnSceneProbe({
    onReady,
    onSprigColors,
    onLeafCount,
    onLeafHeights,
    onGustCount,
    onGroundCount,
    onGroundDecorationCount,
    onSettledLeafLengths,
    onEntityCount,
    onPartCount,
    onPartMismatchFrames,
    onPartMotionSamples,
    onDropMotionSamples,
    onPartMismatchDetail,
    focus = [0, 0.8, 0],
}: {
    onReady: (value: string) => void;
    onSprigColors?: (value: string) => void;
    onEntityCount?: (count: number) => void;
    onPartCount?: (count: number) => void;
    onPartMismatchFrames?: (count: number) => void;
    onPartMotionSamples?: (count: number) => void;
    onDropMotionSamples?: (count: number) => void;
    onPartMismatchDetail?: (detail: string) => void;
    focus?: readonly [number, number, number];
    onGroundCount?: (count: number) => void;
    onGroundDecorationCount?: (count: number) => void;
    onSettledLeafLengths?: (lengths: string) => void;
    onLeafCount?: (count: number) => void;
    onLeafHeights?: (heights: string) => void;
    onGustCount?: (count: number) => void;
}) {
    const camera = useThree((state) => state.camera);
    const scene = useThree((state) => state.scene);
    const time = useSceneTimeUniform();
    const frames = useRef(0);
    const mismatchFrames = useRef(0);
    const motionSamples = useRef(0);
    const dropMotionSamples = useRef(0);
    const previousPartPosition = useRef<Vector3 | null>(null);
    useSceneTimeInvalidation(
        'test:autumn-ready',
        frames.current < 5 || onGroundDecorationCount !== undefined,
    );
    useLayoutEffect(() => {
        camera.lookAt(focus[0], focus[1], focus[2]);
        camera.updateProjectionMatrix();
    }, [camera, focus[0], focus[1], focus[2]]);
    useFrame(() => {
        if (++frames.current < 5) return;
        const leaves = scene.getObjectByName('Weather:AutumnLeaves');
        if (
            leaves instanceof Mesh &&
            leaves.geometry instanceof InstancedBufferGeometry
        ) {
            const { geometry } = leaves;
            onLeafCount?.(geometry.instanceCount);
            const spawn = geometry.getAttribute('leafSpawn');
            const motion = geometry.getAttribute('leafMotion');
            const phase = geometry.getAttribute('leafPhase');
            const heights = [];
            for (let index = 0; index < geometry.instanceCount; index++) {
                const height = spawn.getW(index);
                if (height === 0) continue;
                const sample = sampleAutumnLeaf(
                    {
                        x: motion.getX(index),
                        z: motion.getY(index),
                        rotation: motion.getZ(index),
                        duration: motion.getW(index),
                        phase: phase.getX(index),
                    },
                    time.value,
                    0,
                    0,
                    height,
                );
                heights.push(spawn.getY(index) + sample.y);
            }
            onLeafHeights?.(heights.join(','));
        }
        onGustCount?.(readGameProfileMetadata()?.autumnGustCount ?? 0);
        const canopies: string[] = [];
        const bareBranches: string[] = [];
        const sprigs: string[] = [];
        let groundCount = 0;
        let groundDecorationCount = 0;
        let entityCount = 0;
        let partCount = 0;
        const leafPositions: Vector3[] = [];
        const leafLengths = new Set<string>();
        const expectedPositions: Vector3[] = [];
        // A model LOD crossfade draws a fading chunk twice, once per level,
        // for a moment after mount or a change (`FadingInstanceChunks`).
        let lodFading = false;
        scene.traverse((object) => {
            if (object.name.endsWith(':lod-fade')) lodFading = true;
            if (
                onSettledLeafLengths &&
                object instanceof InstancedMesh &&
                object.name.startsWith('BlockInstances:Autumn:')
            ) {
                // Vertices 0 and 4 are the two tips of the first leaf in
                // the non-indexed geometry, also for a single leaf.
                const positions = object.geometry.attributes.position;
                const matrix = new Matrix4();
                const tip = new Vector3();
                const base = new Vector3();
                object.updateWorldMatrix(true, false);
                for (let index = 0; index < object.count; index++) {
                    object.getMatrixAt(index, matrix);
                    matrix.premultiply(object.matrixWorld);
                    tip.fromBufferAttribute(positions, 0).applyMatrix4(matrix);
                    base.fromBufferAttribute(positions, 4).applyMatrix4(matrix);
                    leafLengths.add(tip.distanceTo(base).toFixed(5));
                }
            }
            if (
                object.name.startsWith('GroundDecorations:page:') &&
                object instanceof InstancedMesh
            )
                groundDecorationCount += object.count;
            if (
                object.name.startsWith('BlockInstances:Autumn:entity:') &&
                object instanceof InstancedMesh
            )
                entityCount += object.count;
            if (
                object.name.startsWith('BlockInstances:Autumn:part:') &&
                object instanceof InstancedMesh
            ) {
                entityCount += object.count;
                partCount += object.count;
                object.updateWorldMatrix(true, false);
                for (let index = 0; index < object.count; index++) {
                    const matrix = new Matrix4();
                    object.getMatrixAt(index, matrix);
                    matrix.premultiply(object.matrixWorld);
                    leafPositions.push(
                        new Vector3().setFromMatrixPosition(matrix),
                    );
                }
            }
            const surfaces = autumnPartLeafSurfaces[object.name];
            if (surfaces) {
                object.updateWorldMatrix(true, false);
                for (const surface of surfaces)
                    expectedPositions.push(
                        object.localToWorld(
                            new Vector3(...surface.position).add(
                                new Vector3(0, 0.006, 0),
                            ),
                        ),
                    );
            }
            if (
                object.name.startsWith('BlockInstances:Autumn:ground:') &&
                object instanceof InstancedMesh
            )
                groundCount += object.count;
            if (
                (object.name.startsWith('Autumn:Canopy:') ||
                    object.name.startsWith('Autumn:BushCanopy:') ||
                    object.name === 'SeasonalMaple_Canopy' ||
                    /^AutumnShrub_.*Gold$/.test(object.name) ||
                    object.name.startsWith('BlockInstances:Bush:canopy:') ||
                    object.name.startsWith('BlockInstances:Tree:canopy:')) &&
                object instanceof Mesh &&
                object.material instanceof MeshStandardMaterial
            ) {
                const shading = hasLeafShading(object) ? 'leafy' : 'smooth';
                for (
                    let index = 0;
                    index <
                    (object instanceof InstancedMesh ? object.count : 1);
                    index++
                )
                    canopies.push(
                        `${foliageColors(object, object.material)}:${shading}:${object.geometry.attributes.position.count}`,
                    );
            }
            // A bare winter Tree draws only its branches, no crown
            // (`getAutumnTreeCanopyStage` in scene/autumnCanopy.ts).
            if (
                (object.name.startsWith('Autumn:Branches:') ||
                    object.name.startsWith('BlockInstances:Tree:branches:')) &&
                object instanceof Mesh
            ) {
                for (
                    let index = 0;
                    index <
                    (object instanceof InstancedMesh ? object.count : 1);
                    index++
                )
                    bareBranches.push(
                        `branches:${object.geometry.attributes.position.count}`,
                    );
            }
            if (
                (object.name.startsWith('Autumn:Sprigs:') ||
                    object.name.startsWith('Autumn:BushSprigs:') ||
                    object.name.startsWith('BlockInstances:Bush:sprigs:') ||
                    object.name.startsWith('BlockInstances:Tree:sprigs:')) &&
                object instanceof Mesh &&
                object.material instanceof MeshStandardMaterial
            ) {
                for (
                    let index = 0;
                    index <
                    (object instanceof InstancedMesh ? object.count : 1);
                    index++
                )
                    sprigs.push(foliageColors(object, object.material));
            }
        });
        onGroundCount?.(groundCount);
        onSettledLeafLengths?.([...leafLengths].join(','));
        onGroundDecorationCount?.(groundDecorationCount);
        onEntityCount?.(entityCount);
        onPartCount?.(partCount);
        const mismatch = leafPositions.find(
            (leaf) =>
                !expectedPositions.some(
                    (surface) => leaf.distanceTo(surface) < 0.002,
                ),
        );
        if (mismatch) {
            mismatchFrames.current++;
            const nearest = Math.min(
                ...expectedPositions.map((surface) =>
                    mismatch.distanceTo(surface),
                ),
            );
            onPartMismatchDetail?.(
                `${mismatch
                    .toArray()
                    .map((v) => v.toFixed(3))
                    .join(',')} nearest ${nearest.toFixed(3)}`,
            );
        }
        const first = leafPositions[0];
        if (
            first &&
            previousPartPosition.current &&
            first.distanceTo(previousPartPosition.current) > 0.0001
        )
            motionSamples.current++;
        previousPartPosition.current = first?.clone() ?? null;
        onPartMismatchFrames?.(mismatchFrames.current);
        onPartMotionSamples?.(motionSamples.current);
        const drop = scene.getObjectByName(
            'Animation:PlacementDropOffset:WoodenBench:part-surface:0',
        );
        if (drop && drop.position.y > 0.005) dropMotionSamples.current++;
        onDropMotionSamples?.(dropMotionSamples.current);
        // Foliage is reported once it settles, so a value read as soon as it
        // appears is the one the scene keeps.
        if (lodFading) return;
        if (canopies.length >= 3) onReady(canopies.join(','));
        else if (canopies.length === 0 && bareBranches.length >= 3)
            onReady(bareBranches.join(','));
        onSprigColors?.(sprigs.join(','));
    });
    return null;
}
