'use client';

import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { useEffect } from 'react';
import { FieldSaveError } from '../../../../components/shared/attributes/FieldSaveError';
import { useChangeSaver } from '../../../../components/shared/attributes/useChangeSaver';
import { useStoredText } from '../../../../components/shared/useStoredText';
import { setRaisedBedPhysicalId } from '../../../(actions)/raisedBedActions';

interface RaisedBedPhysicalIdInputProps {
    raisedBedId: number;
    physicalId: string | null;
}

export function RaisedBedPhysicalIdInput({
    raisedBedId,
    physicalId,
}: RaisedBedPhysicalIdInputProps) {
    const storedId = physicalId ?? '';
    const { field, markSent } = useStoredText(storedId, raisedBedId);
    const { error, load, save } = useChangeSaver(storedId);

    useEffect(() => load(storedId), [load, storedId]);

    function saveId(newId: string) {
        return save(newId, async () => {
            const undo = markSent(newId);
            try {
                await setRaisedBedPhysicalId(raisedBedId, newId || null);
            } catch (caught) {
                undo();
                throw caught;
            }
        });
    }

    return (
        <Stack spacing={1}>
            <Input
                ref={field}
                label="Fizička oznaka"
                defaultValue={storedId}
                onBlur={({ target }) => {
                    target.value = target.value.trim();
                    void saveId(target.value);
                }}
            />
            <FieldSaveError error={error} />
        </Stack>
    );
}
