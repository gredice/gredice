'use client';

import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { useActionState, useEffect, useState } from 'react';
import { SubmitButton } from '../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../components/shared/UnsavedChangesGuard';
import { updateFarmSlackChannelAction } from '../../../(actions)/farmActions';

type FarmSlackChannelFormProps = {
    farmId: number;
    slackChannelId?: string | null;
};

export function FarmSlackChannelForm({
    farmId,
    slackChannelId,
}: FarmSlackChannelFormProps) {
    const [channelValue, setChannelValue] = useState(slackChannelId ?? '');
    const [state, formAction] = useActionState(
        updateFarmSlackChannelAction,
        null,
    );

    useEffect(() => {
        if (state?.success) {
            setChannelValue((prev) => prev.trim());
        }
    }, [state]);

    return (
        <form action={formAction} className="space-y-2">
            <UnsavedChangesGuard failed={state?.success === false} />
            <Stack spacing={2}>
                <Input
                    name="slackChannelId"
                    label="Slack kanal"
                    placeholder="npr. C1234567890"
                    value={channelValue}
                    onChange={(event) => setChannelValue(event.target.value)}
                />
                <input type="hidden" name="farmId" value={farmId} />
                <SubmitButton pendingLabel="Spremanje…">
                    Spremi kanal
                </SubmitButton>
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
