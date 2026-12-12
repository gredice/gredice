'use client';

import { Button } from '@gredice/ui/Button';
import { Check } from '@gredice/ui/icons';
import { acceptRaisedBedFieldAction } from '../../(actions)/raisedBedFieldsActions';
import { AcceptRequestModal } from './AcceptRequestModal';

interface AcceptRaisedBedFieldModalProps {
    raisedBedId: number;
    positionIndex: number;
    expectedPlantCycleEventId: number;
    expectedPlantCycleVersionEventId: number;
    expectedPlantSortId: number;
    label: string;
    raisedBedPhysicalId?: string;
    disabled?: boolean;
    onConfirm?: () => unknown | Promise<unknown>;
}

export function AcceptRaisedBedFieldModal({
    raisedBedId,
    positionIndex,
    expectedPlantCycleEventId,
    expectedPlantCycleVersionEventId,
    expectedPlantSortId,
    label,
    raisedBedPhysicalId,
    disabled = false,
    onConfirm,
}: AcceptRaisedBedFieldModalProps) {
    const handleConfirm = async () => {
        if (onConfirm) {
            await onConfirm();
            return;
        }

        await acceptRaisedBedFieldAction(
            raisedBedId,
            positionIndex,
            expectedPlantCycleEventId,
            expectedPlantSortId,
            expectedPlantCycleVersionEventId,
        );
    };

    return (
        <AcceptRequestModal
            label={label}
            onConfirm={handleConfirm}
            trigger={
                <Button
                    variant="solid"
                    size="sm"
                    className="min-h-10"
                    title="Potvrdi sijanje"
                    disabled={disabled}
                >
                    <Check className="size-4 shrink-0" />
                    Prihvati
                </Button>
            }
            title="Potvrda sijanja"
            header="Potvrda sijanja"
            raisedBedPhysicalId={raisedBedPhysicalId}
        />
    );
}

export default AcceptRaisedBedFieldModal;
