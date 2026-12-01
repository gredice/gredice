import {
    createFeatureFlagOverrides,
    FeatureFlagOverridePage,
} from '@gredice/ui/FeatureFlagOverrides/server';
import * as flags from '../../flags';

export { metadata } from '@gredice/ui/FeatureFlagOverrides/server';

const overrides = createFeatureFlagOverrides('news', flags);

async function saveAction(_state: unknown, formData: FormData) {
    'use server';
    return overrides.save(formData);
}

export default function NewsFeatureFlagOverridePage() {
    return (
        <FeatureFlagOverridePage
            appName="Novosti"
            homePath="/novosti"
            load={overrides.load}
            saveAction={saveAction}
        />
    );
}
