import { getFireworkDensity } from '../newYear/scene/newYearFireworkMeshes';
import type { GameQualityProfile } from '../scene/gameQuality';

type FireworkQuality = {
    /** The most stars and trail pieces drawn at once. */
    capacity: number;
    density: number;
    /** Programmes that may play at once. The rest wait with a lit fuse. */
    limit: number;
};

function getFireworkLimit({
    snowParticleMultiplier,
    tier,
}: Pick<GameQualityProfile, 'snowParticleMultiplier' | 'tier'>) {
    switch (tier) {
        case 'high':
            return 4;
        case 'medium':
            return 3;
        case 'auto-constrained':
            return 2;
        case 'low':
            return 1;
        case 'custom':
            return 1 + Math.round(Math.min(1, snowParticleMultiplier) * 3);
    }
}

export function getFireworkQuality(
    profile: Pick<GameQualityProfile, 'snowParticleMultiplier' | 'tier'>,
): FireworkQuality {
    const density = getFireworkDensity(profile);
    const limit = getFireworkLimit(profile);
    return {
        capacity: Math.ceil(density * (8_000 + 3_000 * (limit - 1))),
        density,
        limit,
    };
}
