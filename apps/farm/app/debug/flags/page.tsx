import {
    createFeatureFlagOverrides,
    FeatureFlagOverridePage,
} from '@gredice/ui/FeatureFlagOverrides/server';
import * as flags from '../../flags';

export { metadata } from '@gredice/ui/FeatureFlagOverrides/server';

const overrides = createFeatureFlagOverrides('farm', flags);

async function saveAction(_state: unknown, formData: FormData) {
    'use server';
    return overrides.save(formData);
}

export default function FarmFeatureFlagOverridePage() {
    return (
        <FeatureFlagOverridePage
            appName="Farma"
            hasOverview
            load={overrides.load}
            saveAction={saveAction}
        />
    );
}
