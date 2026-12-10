'use client';

import type { Stack } from '../../types/Stack';
import { FrostSparkleClock } from '../cold/FrostSparkleClock';
import { FogLayer } from './fog/FogLayer';
import { RainLayer } from './rain/RainLayer';
import { CloudShadowDriver } from './sky/CloudShadowDriver';
import { SkyClouds } from './sky/SkyClouds';
import { MagicSnowLayer } from './snow/MagicSnowLayer';
import { SnowLayer } from './snow/SnowLayer';
import { StormLayer } from './storm/StormLayer';
import { WindLayer } from './wind/WindLayer';

/**
 * The single mount point of the weather (GAME_ART.md "Weather"). Every layer
 * reads the shared `useWeatherFrame()` and holds its own render lease only
 * while it moves, so this list is the whole weather system: the cloud band
 * and haze, moving cloud shadows, rain, snow, fog and mist, the storm bolt,
 * wind and the twinkle of the frost sparkles. Sky props switch themselves
 * off in the avatar views.
 *
 * `displayedStacks` are the stacks the scene draws: the magic snow block's local
 * snowfall stands on them and is the one layer that follows a block.
 */
export function WeatherLayers({
    displayedStacks,
    gardenId,
    stacks,
}: {
    displayedStacks: Stack[] | undefined;
    gardenId: number | undefined;
    stacks: Stack[] | undefined;
}) {
    return (
        <>
            <SkyClouds />
            <CloudShadowDriver stacks={stacks} />
            <RainLayer gardenId={gardenId} stacks={stacks} />
            <SnowLayer />
            <MagicSnowLayer stacks={displayedStacks} />
            <FogLayer gardenId={gardenId} stacks={stacks} />
            <StormLayer />
            <WindLayer />
            <FrostSparkleClock />
        </>
    );
}
