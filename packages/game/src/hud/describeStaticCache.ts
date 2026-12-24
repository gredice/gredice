import type { GameProfileMetadata } from '../scene/gameProfileMetadata';

/** Whether the game reuses its picture of the still garden, and why not. */
export function describeStaticCache({
    staticOpaqueSceneCacheBenefitNetGpuMsPerFrame: savedMs,
    staticOpaqueSceneCacheBenefitReason: benefitReason,
    staticOpaqueSceneCacheBenefitStatus: status,
    staticOpaqueSceneCacheReason: reason,
    staticOpaqueSceneCacheState: state,
}: GameProfileMetadata = {}) {
    // Too large a picture is never measured. The benefit gate then still says
    // what it knew before.
    if (state === 'unsupported') return `off · ${reason ?? 'n/a'}`;
    if (status === 'enabled')
        return `on · saves ${Math.round((savedMs ?? 0) * 10) / 10} ms per frame`;
    return `off · ${benefitReason ?? 'n/a'}`;
}
