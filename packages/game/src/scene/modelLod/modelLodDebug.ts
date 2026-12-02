import { MeshBasicMaterial } from 'three';
import { markModelLodMaterial } from './modelLodMaterialOwnership';

export const modelLodDebugColors = ['#32dc83', '#ffbc38', '#db6dff'] as const;

export type ModelLodDebugMaterials = readonly MeshBasicMaterial[];

export function createModelLodDebugMaterials() {
    return modelLodDebugColors.map((color) =>
        markModelLodMaterial(
            new MeshBasicMaterial({
                color,
                depthWrite: false,
                fog: false,
                toneMapped: false,
                wireframe: true,
            }),
        ),
    );
}
