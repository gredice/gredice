import { resolveCloudShadowOvercast } from '../../cloudShadowAttenuation';
import type { ViewBasis } from '../skyLayout';
import type { WeatherFrame } from '../WeatherFrameContext';
import { resolveCloudDrift } from '../windClass';

/**
 * The cloud drift of a weather frame (`resolveCloudDrift`). The band clouds,
 * the overcast deck and the cloud shadows all read it, so they move the
 * same way on screen at every turn of the view.
 */
export function createWeatherCloudDrift({
    amounts,
    reducedMotion,
    camera,
}: Pick<WeatherFrame, 'amounts' | 'reducedMotion' | 'camera'>) {
    let previous: ViewBasis['right'] | undefined;
    let drift:
        | {
              axis: { x: number; z: number };
              bandPxPerSecond: number;
              groundPerSecond: number;
          }
        | undefined;

    // The band and its shadows read the same direction in the frame it
    // changes. Zooming without turning leaves it intact.
    return () => {
        const right = camera.readField()?.basis.right;
        if (!drift || right !== previous) {
            previous = right;
            const { axisX, axisZ, groundPerSecond, bandPxPerSecond } =
                resolveCloudDrift({
                    overcast: resolveCloudShadowOvercast(amounts.cloudy),
                    reducedMotion,
                    right,
                    windClass: amounts.windClass,
                    windDirection: amounts.windDirection,
                });
            drift = {
                axis: { x: axisX, z: axisZ },
                bandPxPerSecond,
                groundPerSecond,
            };
        }
        return drift;
    };
}
