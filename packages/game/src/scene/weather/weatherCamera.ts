import { type Camera, OrthographicCamera } from 'three';
import type { GameCameraSnapshot } from '../../controls/GameCameraRigApi';
import type { ViewBasis } from './skyLayout';
import { resolveWeatherViewSize } from './weatherView';

function normalized(x: number, y: number, z: number, sign = 1) {
    const length = Math.hypot(x, y, z) || 1;
    return {
        x: (sign * x) / length,
        y: (sign * y) / length,
        z: (sign * z) / length,
    };
}

/** Camera axes from a camera's world matrix (column-major elements). */
export function resolveWeatherViewBasis(
    elements: ArrayLike<number>,
): ViewBasis {
    const at = (index: number) => elements[index] ?? 0;
    return {
        right: normalized(at(0), at(1), at(2)),
        up: normalized(at(4), at(5), at(6)),
        forward: normalized(at(8), at(9), at(10), -1),
        origin: { x: at(12), y: at(13), z: at(14) },
    };
}

type WeatherField = ReturnType<typeof resolveWeatherViewSize> & {
    basis: Pick<ViewBasis, 'right' | 'forward'>;
};

export type WeatherView = WeatherField & { basis: ViewBasis };

function sameAxis(a: ViewBasis['right'], b: ViewBasis['right']) {
    return (
        Math.abs(a.x - b.x) < 1e-10 &&
        Math.abs(a.y - b.y) < 1e-10 &&
        Math.abs(a.z - b.z) < 1e-10
    );
}

/** One camera snapshot per move. Particle fields only depend on scale and axes. */
export function createWeatherCamera(
    camera: Camera,
    size: { width: number; height: number },
    readSnapshot: () => GameCameraSnapshot | null,
) {
    let last: GameCameraSnapshot | null | undefined;
    let view: WeatherView | null = null;
    let field: WeatherField | null = null;

    function readView() {
        if (!(camera instanceof OrthographicCamera)) return null;
        const snapshot = readSnapshot();
        if (snapshot !== last) {
            last = snapshot;
            camera.updateMatrixWorld();
            const basis = resolveWeatherViewBasis(camera.matrixWorld.elements);
            const dimensions = resolveWeatherViewSize(camera.zoom, size);
            view = { ...dimensions, basis };
            if (
                !field ||
                field.pixelsPerUnit !== dimensions.pixelsPerUnit ||
                !sameAxis(field.basis.right, basis.right) ||
                !sameAxis(field.basis.forward, basis.forward)
            ) {
                field = {
                    ...dimensions,
                    basis: { right: basis.right, forward: basis.forward },
                };
            }
        }
        return view;
    }

    return {
        readView,
        readField() {
            readView();
            return field;
        },
    };
}
