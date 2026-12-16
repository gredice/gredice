import {
    Color,
    InstancedMesh,
    Matrix4,
    MeshStandardMaterial,
    SphereGeometry,
} from 'three';
import type { ModelLodLevel } from '../scene/modelLod/modelLod';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import { adventPineScale } from './pineAdventSnow';

type Placement = { x: number; y: number; z: number; color?: string };

// Keep every ornament. Only the roundness changes at smaller screen sizes.
// The near spheres have the same dimensions and segments as the individual draws.
export function createAdventDecorationBatch(
    kind: 'ball' | 'bulb',
    positions: readonly Placement[],
) {
    if (!positions.length) return null;
    const balls = kind === 'ball';
    const shapes = balls
        ? [
              new SphereGeometry(0.4, 10, 8),
              new SphereGeometry(0.4, 8, 5),
              new SphereGeometry(0.4, 6, 4),
          ]
        : [
              new SphereGeometry(0.2, 8, 6),
              new SphereGeometry(0.2, 6, 4),
              new SphereGeometry(0.2, 5, 3),
          ];
    const material = new MeshStandardMaterial(
        balls
            ? { roughness: seasonalRoles.holidayRed.roughness }
            : {
                  color: seasonalRoles.lampWarm.albedo,
                  emissive: seasonalEmissive.lampWarm,
                  emissiveIntensity: 1.4,
                  roughness: seasonalRoles.lampWarm.roughness,
              },
    );
    const mesh = new InstancedMesh(shapes[0], material, positions.length);
    mesh.name = balls ? 'PineAdvent_Balls' : 'PineAdvent_Lights';
    mesh.castShadow = balls;
    // Cancel the pine's horizontal compression so the spheres stay round.
    const matrix = new Matrix4().makeScale(1, adventPineScale[0], 1);
    const color = new Color();
    for (const [index, position] of positions.entries()) {
        mesh.setMatrixAt(
            index,
            matrix.setPosition(position.x, position.y - 0.6, position.z),
        );
        if (position.color) mesh.setColorAt(index, color.set(position.color));
    }

    return {
        mesh,
        setLevel(level: ModelLodLevel) {
            mesh.geometry = shapes[level];
        },
        dispose() {
            mesh.dispose();
            material.dispose();
            for (const shape of shapes) shape.dispose();
        },
    };
}
