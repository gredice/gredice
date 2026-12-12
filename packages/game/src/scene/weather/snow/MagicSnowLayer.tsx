'use client';

import { MagicSnowfall } from '../../../entities/MagicSnowfall';
import type { Stack } from '../../../types/Stack';
import {
    isWeatherLayerHidden,
    useWeatherField,
    useWeatherFrame,
} from '../WeatherFrameContext';

/**
 * The magic snow block's local snowfall (GAME_ART.md, the
 * `Block_Snow_Falling` rule and "Weather > Snow"): the flakes of normal
 * snowfall over the patch of snow each magic block lies in, whatever the
 * weather. It reads the same weather frame as `SnowLayer`, so the two can
 * never look different, and is hidden with `hideWeather=snow` like it.
 * `stacks` are the stacks the scene draws.
 */
export function MagicSnowLayer({ stacks }: { stacks: Stack[] | undefined }) {
    const frame = useWeatherFrame();
    const view = useWeatherField(frame);
    if (isWeatherLayerHidden(frame, 'snow')) {
        return null;
    }
    return (
        <MagicSnowfall
            frame={{
                caps: frame.caps,
                reducedMotion: frame.reducedMotion,
                roles: frame.roles,
                view,
            }}
            stacks={stacks}
        />
    );
}
