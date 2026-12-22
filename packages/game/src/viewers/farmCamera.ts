import { Vector3 } from 'three';
import {
    defaultGameCameraPosition,
    defaultGameCameraZoom,
} from '../gameCamera';
import { gameSurfaceGradient } from '../scene/gameArtStyle';

export function getFarmCameraView(width: number, height: number) {
    // Look from +X/-Z. Beds 1–3 run down to the left, 4–6 recede up to the left.
    const initialWorldRotation = -1;
    const offset = new Vector3(...defaultGameCameraPosition).applyAxisAngle(
        new Vector3(0, 1, 0),
        initialWorldRotation * (Math.PI / 2),
    );

    // Fit the seven-tile diagonal of the first row on narrow screens.
    const narrow = width < 720;
    const cameraZoom = Math.max(
        32,
        Math.min(
            defaultGameCameraZoom,
            narrow ? ((width - 32) * Math.SQRT2) / 7 : width / 7,
            (height - 140) / 6.8,
        ),
    );
    // Aim into the second row on wide screens. The right edge of bed 1
    // (-2.5, -1.5) and the near edge of bed 3 (2.5, -1.5) limit the pan.
    // In this view screen right follows -(x + z), down follows x - z.
    const spaceRight = width / 2 - (narrow ? 16 : cameraZoom);
    const spaceBelow =
        (height - (narrow ? 140 : 102)) / 2 - (narrow ? 125 : 145);
    const rowExtent = 2.5 + 1.5;
    const sum = Math.min(
        4.5,
        (spaceRight * Math.SQRT2) / cameraZoom - rowExtent,
    );
    const depth = Math.min(
        narrow ? 2 : 1.5,
        (spaceBelow * Math.sqrt(6)) / cameraZoom - rowExtent,
    );
    const target = new Vector3(
        (sum - depth) / 2,
        gameSurfaceGradient.floorHeight,
        (sum + depth) / 2,
    );
    return {
        initialWorldRotation,
        cameraTarget: target.toArray(),
        cameraPosition: offset.add(target).toArray(),
        cameraZoom,
    };
}
