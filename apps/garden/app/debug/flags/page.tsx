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
    enableGardenMeadowFlag,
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
