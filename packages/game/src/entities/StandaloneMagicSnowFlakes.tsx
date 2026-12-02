import { MagicSnowFlakes } from './MagicSnowFlakes';
import { useStandaloneMagicSnowFrame } from './useStandaloneMagicSnowFrame';

/**
 * The magic snow block's snowfall where there is no weather provider (the
 * HUD drag preview, the entity viewer): the same flakes as in the garden
 * (`MagicSnowFlakes`), from `useStandaloneMagicSnowFrame`.
 */
export function StandaloneMagicSnowFlakes({
    depth,
    seedKey,
    width,
}: {
    depth: number;
    seedKey: string;
    width: number;
}) {
    const frame = useStandaloneMagicSnowFrame();
    return (
        <MagicSnowFlakes
            depth={depth}
            frame={frame}
            seedKey={seedKey}
            width={width}
        />
    );
}
