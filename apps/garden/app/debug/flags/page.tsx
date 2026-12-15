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
    enableGardenSandDetailsFlag,
    enableGardenSoilDetailsFlag,
    enableGardenStoneDetailsFlag,
    enableGardenSwampDetailsFlag,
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
    enableGardenChunkyPlantsFlag,
    enableGardenWebGpuFlag,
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
