'use client';

import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { useActionState, useEffect, useState } from 'react';
import { SubmitButton } from '../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../components/shared/UnsavedChangesGuard';
import { updateFarmSnowAccumulationAction } from '../../../(actions)/farmActions';

type FarmSnowAccumulationFormProps = {
    farmId: number;
    snowAccumulation: number;
};

export function FarmSnowAccumulationForm({
    farmId,
    snowAccumulation,
}: FarmSnowAccumulationFormProps) {
    const [accumulation, setAccumulation] = useState(
        snowAccumulation.toString(),
    );
    const [state, formAction] = useActionState(
        updateFarmSnowAccumulationAction,
        null,
    );

    useEffect(() => {
        if (state?.success) {
            setAccumulation((prev) => prev.trim());
        }
    }, [state]);

    return (
        <form action={formAction} className="space-y-2">
            <UnsavedChangesGuard failed={state?.success === false} />
            <Stack spacing={2}>
                <Input
                    name="snowAccumulation"
                    label="Snijeg (cm)"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="0.0"
                    value={accumulation}
                    onChange={(event) => setAccumulation(event.target.value)}
                />
                <input type="hidden" name="farmId" value={farmId} />
                <SubmitButton pendingLabel="Spremanje…">Spremi</SubmitButton>
                {state && (
                    <p
                        className={`text-sm ${
                            state.success ? 'text-green-600' : 'text-red-600'
                        }`}
                    >
                        {state.message}
                    </p>
                )}
            </Stack>
        </form>
    );
}
