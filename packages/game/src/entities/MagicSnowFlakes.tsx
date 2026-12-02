import { useMemo } from 'react';
import { useSceneTimeInvalidation } from '../scene/SceneTime';
import { SnowDiscs } from '../scene/Snow/SnowDiscs';
import { SnowIconFlakes } from '../scene/Snow/SnowIconFlakes';
import {
    type LocalSnowFieldView,
    useLocalSnowField,
} from '../scene/Snow/useLocalSnowField';
import type { ResolvedWeatherRoles } from '../scene/weather/weatherRoles';
import type { WeatherTierCaps } from '../scene/weather/weatherTierCaps';
import { magicSnowfallField, magicSnowfallStyle } from './magicSnowfallAreas';

/**
 * What the magic snow block's snowfall takes from the weather: the part of a
 * `WeatherFrame` that normal snowfall draws its flakes from. Inside the
 * weather provider it is the frame itself; a preview outside it builds one
 * with `useStandaloneMagicSnowFrame`.
 */
export type MagicSnowFrame = {
    caps: Pick<WeatherTierCaps, 'iconFlakeShare' | 'snowMultiplier'>;
    reducedMotion: boolean;
    roles: Pick<
        ResolvedWeatherRoles,
        | 'flakeCore'
        | 'flakeEdge'
        | 'iconFlakeFace'
        | 'iconFlakeGlint'
        | 'iconFlakeRim'
    >;
    /** Null in the avatar (perspective) views. */
    view: LocalSnowFieldView | null;
};

/**
 * One local snowfall of the magic snow block: the same disc and icon flakes
 * as normal snowfall (GAME_ART.md "Weather > Snow"; same shaders, pixel
 * sizes, role colours, fall speed, sway, icon share and spin, and the same
 * reduced motion), over `width` by `depth` tiles. The parent group sits at
 * the centre of the patch, on the top of the block: flakes fade in at the
 * top of the field, out as they land and out toward the sides of the patch.
 * Two instanced draws; motion is in the vertex shader on the scene clock.
 */
export function MagicSnowFlakes({
    depth,
    frame,
    seedKey,
    width,
}: {
    depth: number;
    frame: MagicSnowFrame;
    /** Tells this snowfall's flakes apart from every other field's. */
    seedKey: string;
    width: number;
}) {
    const { caps, reducedMotion, roles } = frame;
    const { iconFlakeShare, snowMultiplier } = caps;
    const { discs, field, iconFlakes, total } = useMemo(
        () =>
            magicSnowfallField(width, depth, {
                iconFlakeShare,
                snowMultiplier,
            }),
        [depth, iconFlakeShare, snowMultiplier, width],
    );
    const uniforms = useLocalSnowField(frame, field);
    // The lease normal snowfall holds while it falls. Leases of one name are
    // counted (`acquireSharedRenderLease`), so this one and the weather's
    // start and stop without ending each other.
    useSceneTimeInvalidation('snow-particles', total > 0);

    return (
        <group name="MagicSnowfall:Flakes">
            <SnowDiscs
                capacity={magicSnowfallStyle.discCapacity}
                count={discs}
                field={uniforms}
                name="MagicSnowfall:SnowFlakes"
                roles={roles}
                seedKey={`magic-snow-discs:${seedKey}`}
            />
            <SnowIconFlakes
                capacity={magicSnowfallStyle.iconCapacity}
                count={iconFlakes}
                field={uniforms}
                name="MagicSnowfall:SnowIconFlakes"
                reducedMotion={reducedMotion}
                roles={roles}
                seedKey={`magic-snow-icons:${seedKey}`}
            />
        </group>
    );
}
