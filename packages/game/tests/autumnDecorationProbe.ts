import {
    Box3,
    type Camera,
    InstancedBufferGeometry,
    Mesh,
    type Object3D,
    type Scene,
    ShaderMaterial,
    Vector3,
} from 'three';

// Rain now falls in a single scene layer. Props keep snow caps, but drawing
// their geometry a second time for wetness would be a regression.
export function countAutumnRainDrops(scene: Scene) {
    const drops = scene.getObjectByName('Weather:RainDrops');
    return drops instanceof Mesh &&
        drops.visible &&
        drops.geometry instanceof InstancedBufferGeometry
        ? drops.geometry.instanceCount
        : 0;
}

export function countDecorationOverlays(root: Object3D) {
    let snow = 0;
    let wetOverlays = 0;
    root.traverse((node) => {
        if (node.name === 'SnowOverlay') snow++;
        if (
            node instanceof Mesh &&
            node.material instanceof ShaderMaterial &&
            'uWetness' in node.material.uniforms
        )
            wetOverlays++;
    });
    return { snow, wetOverlays };
}

// Aim at the lantern frame, clear of the decorative halo. On the bench
// the raised pumpkin can hide the middle of the seat from this camera.
export function decorationNeighborTargets(
    scene: Scene,
    camera: Camera,
    size: { width: number; height: number },
) {
    return ['lantern', 'bench'].map((id) => {
        const root = scene.getObjectByName(`review:${id}`);
        const seat = root?.getObjectByName('WoodenBench_SeatSlatCenter');
        const target =
            id === 'lantern'
                ? root?.getObjectByName('WoodenHandLantern_Frame')
                : (seat ?? root);
        if (!target) throw new Error(`Missing neighbor ${id}`);
        const bounds = new Box3().setFromObject(target);
        const point = bounds.getCenter(new Vector3());
        if (seat) point.x += (bounds.max.x - point.x) * 0.7;
        point.setY(bounds.max.y - 0.005).project(camera);
        return {
            id,
            x: ((point.x + 1) * size.width) / 2,
            y: ((1 - point.y) * size.height) / 2,
        };
    });
}
