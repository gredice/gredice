import { getMistRollGeometryData } from './fog/mistRollGeometry';
import {
    resolveCloudBandReserve,
    resolveMistRollUnitHalf,
    resolveMistSkyRolls,
} from './fog/mistRollLayout';
import {
    type GardenFootprintVolumes,
    projectGardenFootprint,
} from './gardenFootprint';
import { layoutSky, type ViewRect } from './skyLayout';
import type { WeatherView } from './weatherCamera';

type ProjectionInputs = {
    readView: () => WeatherView | null;
    volumes: GardenFootprintVolumes;
    cloudy: number;
    thunder: boolean;
    storm: number;
    windClass: number;
    mistVisible: boolean;
    mistSkyRollCap: number;
};

function project(
    {
        volumes,
        cloudy,
        thunder,
        storm,
        windClass,
        mistVisible,
        mistSkyRollCap,
    }: ProjectionInputs,
    view: WeatherView | null,
) {
    const start = performance.now();
    const footprint = view ? projectGardenFootprint(volumes, view.basis) : null;
    const projected = performance.now();
    const skyLayout =
        view && footprint
            ? layoutSky({
                  cloudy,
                  obstacles: footprint,
                  thunder,
                  view,
                  windClass,
              })
            : null;
    const timings = {
        footprintMs: projected - start,
        layoutMs: performance.now() - projected,
    };
    // Reserve the cloud band and lightning first, then mist, then wind swooshes.
    function skyProps() {
        const mistBand =
            mistVisible && view && footprint
                ? resolveCloudBandReserve({
                      cloudy,
                      storm,
                      thunder,
                      view,
                      obstacles: footprint,
                  })
                : null;
        if (!mistVisible || !view || !footprint || !skyLayout) {
            return {
                mistBand,
                mistSkyRolls: [],
                reserved: skyLayout?.placed ?? [],
            };
        }
        const sizes = getMistRollGeometryData().map((data) => data.size);
        const mistSkyRolls = resolveMistSkyRolls({
            cap: mistSkyRollCap,
            view,
            obstacles: footprint,
            placed: skyLayout.placed,
            band: mistBand,
            pad: skyLayout.pad,
            unitHalf: resolveMistRollUnitHalf(view.basis, sizes),
        });
        const [padU, padV] = skyLayout.pad;
        return {
            mistBand,
            mistSkyRolls,
            reserved: [
                ...skyLayout.placed,
                ...mistSkyRolls.map(
                    ({ rect }): ViewRect => [
                        rect[0] - padU,
                        rect[1] - padV,
                        rect[2] + padU,
                        rect[3] + padV,
                    ],
                ),
            ],
        };
    }
    return { view, footprint, skyLayout, timings, skyProps: skyProps() };
}

/** All layers see the same layout. Panning invalidates only this camera's projection. */
export function createWeatherProjection(inputs: ProjectionInputs) {
    let current: ReturnType<typeof project> | undefined;
    return () => {
        const view = inputs.readView();
        if (!current || current.view !== view) current = project(inputs, view);
        return current;
    };
}
