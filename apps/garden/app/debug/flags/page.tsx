import {
    createFeatureFlagOverrides,
    FeatureFlagOverridePage,
} from '@gredice/ui/FeatureFlagOverrides/server';
import {
    addressDistanceVerificationFlag,
    deliveryChargeAtCheckoutFlag,
    enableAdventCalendarDateSimulationFlag,
    enableAdventCalendarRedesignFlag,
    enableDebugCloseupFlag,
    enableDebugHudFlag,
    enableGardenAvatarFlag,
    enableGardenChunkyPlantsFlag,
    enableGardenMeadowFlag,
    enableGardenPlantDetailsFlag,
    enableGardenSandDetailsFlag,
    enableGardenSoilDetailsFlag,
    enableGardenStaticCacheEverywhereFlag,
    enableGardenStoneDetailsFlag,
    enableGardenSwampDetailsFlag,
    enableGardenTreeDetailsFlag,
    enableGardenWebGpuFlag,
    enableSuncokretDebugFlag,
} from '../../flags';

export { metadata } from '@gredice/ui/FeatureFlagOverrides/server';

const overrides = createFeatureFlagOverrides('garden', {
    addressDistanceVerificationFlag,
    deliveryChargeAtCheckoutFlag,
    enableAdventCalendarDateSimulationFlag,
    enableAdventCalendarRedesignFlag,
    enableDebugCloseupFlag,
    enableDebugHudFlag,
    enableGardenAvatarFlag,
    enableGardenMeadowFlag,
    enableGardenSwampDetailsFlag,
    enableGardenSandDetailsFlag,
    enableGardenSoilDetailsFlag,
    enableGardenStoneDetailsFlag,
    enableGardenTreeDetailsFlag,
    enableGardenPlantDetailsFlag,
    enableGardenChunkyPlantsFlag,
    enableGardenWebGpuFlag,
    enableGardenStaticCacheEverywhereFlag,
    enableSuncokretDebugFlag,
});

async function saveAction(_state: unknown, formData: FormData) {
    'use server';
    return overrides.save(formData);
}

export default function GardenFeatureFlagOverridePage() {
    return (
        <FeatureFlagOverridePage
            appName="Vrt"
            hasOverview
            load={overrides.load}
            saveAction={saveAction}
        />
    );
}
