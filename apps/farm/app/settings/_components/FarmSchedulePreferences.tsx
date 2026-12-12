'use client';

import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Stack } from '@gredice/ui/Stack';
import { Switch } from '@gredice/ui/Switch';
import { useActionState, useState } from 'react';
import { FarmViewPicker } from '../../../components/FarmViewPicker';
import {
    type ScheduleGrouping,
    scheduleGroupingOptions,
    useScheduleGrouping,
} from '../../schedule/useScheduleGrouping';
import {
    type FarmSchedulePreferenceActionState,
    updateFarmSchedulePreference,
} from '../actions';

export function FarmSchedulePreferences({
    groupWateringOperations,
    userId,
}: {
    userId: string;
    groupWateringOperations: boolean;
}) {
    const { grouping, saveGrouping, saveError } = useScheduleGrouping(userId);
    const [enabled, setEnabled] = useState(groupWateringOperations);
    const [state, formAction, isPending] = useActionState<
        FarmSchedulePreferenceActionState,
        FormData
    >(updateFarmSchedulePreference, null);
    const savedEnabled = state?.success
        ? state.enabled
        : groupWateringOperations;

    return (
        <section className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="farm-section-title">Raspored</h2>
                <FarmViewPicker<ScheduleGrouping>
                    label="Grupiranje zadataka na ovom uređaju"
                    value={grouping}
                    options={scheduleGroupingOptions}
                    onValueChange={saveGrouping}
                />
            </div>
            {saveError && (
                <Alert color="danger" role="alert">
                    Prikaz nije spremljen na ovom uređaju.
                </Alert>
            )}
            <form
                className="farm-panel p-4"
                action={formAction}
                aria-busy={isPending}
            >
                <Stack spacing={3}>
                    <input
                        type="hidden"
                        name="groupWateringOperations"
                        value={enabled ? 'true' : 'false'}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <Switch
                            className="overflow-visible before:absolute before:inset-x-0 before:-inset-y-3"
                            checked={enabled}
                            disabled={isPending}
                            label="Grupiraj zalijevanje i berbu"
                            description="Na vrhu prikaza Po radnji."
                            onCheckedChange={setEnabled}
                        />
                        <Button
                            type="submit"
                            size="lg"
                            className="grow rounded-xl sm:grow-0"
                            loading={isPending}
                            disabled={isPending || enabled === savedEnabled}
                        >
                            Spremi
                        </Button>
                    </div>
                    {state?.message &&
                        (!state.success || enabled === savedEnabled) && (
                            <Alert color={state.success ? 'success' : 'danger'}>
                                {state.message}
                            </Alert>
                        )}
                </Stack>
            </form>
        </section>
    );
}
