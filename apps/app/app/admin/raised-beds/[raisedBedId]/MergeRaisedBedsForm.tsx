'use client';

import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { useState } from 'react';
import { ConfirmActionButton } from '../../../../components/shared/ConfirmActionButton';
import { mergeRaisedBedsAction } from '../../../(actions)/raisedBedActions';

export function MergeRaisedBedsForm({
    targetRaisedBedId,
    targetRaisedBedName,
}: {
    targetRaisedBedId: number;
    targetRaisedBedName: string;
}) {
    const [sourceRaisedBedId, setSourceRaisedBedId] = useState('');
    const [mergedMessage, setMergedMessage] = useState<string | null>(null);

    async function merge() {
        setMergedMessage(null);
        const formData = new FormData();
        formData.set('sourceRaisedBedId', sourceRaisedBedId);
        formData.set('targetRaisedBedId', targetRaisedBedId.toString());
        const result = await mergeRaisedBedsAction(null, formData);
        if (result?.success) {
            setMergedMessage(result.message);
        }
        return result;
    }

    return (
        <Stack spacing={2}>
            <Input
                label="ID gredice za spajanje"
                type="number"
                min="1"
                value={sourceRaisedBedId}
                onChange={(event) => setSourceRaisedBedId(event.target.value)}
                helperText="Unesite ID druge gredice s istom fizičkom oznakom."
            />
            <ConfirmActionButton
                action={merge}
                confirmLabel="Spoji gredice"
                dialogTitle="Spajanje gredica"
                disabled={!sourceRaisedBedId}
                explanation={`Biljke, radnje, obavijesti, senzori i povijest gredice #${sourceRaisedBedId} prelaze u gredicu „${targetRaisedBedName}”. Gredica #${sourceRaisedBedId} i njezine neplaćene stavke u košarici se brišu. To se ne može poništiti.`}
                question={`Spojiti gredicu #${sourceRaisedBedId} u gredicu „${targetRaisedBedName}” (#${targetRaisedBedId})?`}
            >
                Spoji gredice
            </ConfirmActionButton>
            {mergedMessage && (
                <p className="text-sm text-green-600">{mergedMessage}</p>
            )}
        </Stack>
    );
}
