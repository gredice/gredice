import type { GameQualityProfile } from '../scene/gameQuality';
import type { Stack } from '../types/Stack';
import { MagicSnowfall } from './MagicSnowfall';
import { useStandaloneMagicSnowFrame } from './useStandaloneMagicSnowFrame';

/**
 * The magic snow blocks' snowfalls in a scene drawn without weather (a
 * viewer with `noWeather`), where there is no weather frame to read. The
 * block snows there too, with the same flakes (`MagicSnowfall`).
 */
export function StandaloneMagicSnowfall({
    quality,
    stacks,
}: {
    /** The profile the scene draws with. */
    quality: GameQualityProfile;
    stacks: Stack[] | undefined;
}) {
    const frame = useStandaloneMagicSnowFrame(quality);
    return <MagicSnowfall frame={frame} stacks={stacks} />;
}
