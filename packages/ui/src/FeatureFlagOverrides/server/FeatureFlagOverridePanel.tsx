import { FeatureFlagOverrideForm } from '../FeatureFlagOverrideForm';
import type { FeatureFlagOverrideAction } from '../featureFlagOverrideTypes';
import type { createFeatureFlagOverrides } from './featureFlagOverrides';

export async function FeatureFlagOverridePanel({
    load,
    saveAction,
}: {
    load: ReturnType<typeof createFeatureFlagOverrides>['load'];
    saveAction: FeatureFlagOverrideAction;
}) {
    const state = await load();
    if ('message' in state) {
        return (
            <p className="rounded-2xl border bg-card p-5 text-sm">
                {state.message}
            </p>
        );
    }
    return (
        <FeatureFlagOverrideForm rows={state.rows} saveAction={saveAction} />
    );
}
