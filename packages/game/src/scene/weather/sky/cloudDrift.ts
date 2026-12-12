import { resolveCloudShadowOvercast } from '../../cloudShadowAttenuation';
import type { ViewBasis } from '../skyLayout';
import type { WeatherFrame } from '../WeatherFrameContext';
import { resolveCloudDrift } from '../windClass';

/**
 * The cloud drift of a weather frame (`resolveCloudDrift`). The band clouds,
 * the overcast deck and the cloud shadows all read it, so they move the
 * same way on screen at every turn of the view.
 */
export function resolveWeatherCloudDrift(
    { amounts, reducedMotion }: Pick<WeatherFrame, 'amounts' | 'reducedMotion'>,
    right: ViewBasis['right'] | undefined,
) {
    return resolveCloudDrift({
        overcast: resolveCloudShadowOvercast(amounts.cloudy),
        reducedMotion,
        right,
        windClass: amounts.windClass,
        windDirection: amounts.windDirection,
    });
}
