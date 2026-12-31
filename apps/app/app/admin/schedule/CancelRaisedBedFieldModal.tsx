'use client';

import { cancelRaisedBedFieldAction } from '../../(actions)/raisedBedFieldsActions';
import { CancelRequestModal } from './CancelRequestModal';

interface CancelRaisedBedFieldModalProps {
    field: {
        raisedBedId: number;
        positionIndex: number;
        expectedPlantCycleEventId: number;
        expectedPlantCycleVersionEventId: number;
        expectedPlantSortId: number;
    };
    fieldLabel: string;
    notifiesCustomer: boolean;
    trigger: React.ReactElement;
    onSubmit?: (formData: FormData) => unknown | Promise<unknown>;
}

export function CancelRaisedBedFieldModal({
    field,
    fieldLabel,
    notifiesCustomer,
    trigger,
    onSubmit,
}: CancelRaisedBedFieldModalProps) {
    return (
        <CancelRequestModal
            label={fieldLabel}
            trigger={trigger}
            onSubmit={onSubmit ?? cancelRaisedBedFieldAction}
            hiddenFields={
                <>
                    <input
                        type="hidden"
                        name="raisedBedId"
                        value={field.raisedBedId}
                    />
                    <input
                        type="hidden"
                        name="positionIndex"
                        value={field.positionIndex}
                    />
                    <input
                        type="hidden"
                        name="expectedPlantCycleEventId"
                        value={field.expectedPlantCycleEventId}
                    />
                    <input
                        type="hidden"
                        name="expectedPlantCycleVersionEventId"
                        value={field.expectedPlantCycleVersionEventId}
                    />
                    <input
                        type="hidden"
                        name="expectedPlantSortId"
                        value={field.expectedPlantSortId}
                    />
                </>
            }
            description={
                notifiesCustomer
                    ? 'Kupac dobiva natrag plaćeni iznos u suncokretima, i kad je platio eurima. Vraća se najviše jednom po sadnji. Za biljku iz zalihe nema povrata. Kupac će dobiti obavijest s razlogom otkazivanja. To se ne može poništiti.'
                    : 'Sijanje će biti otkazano. To se ne može poništiti.'
            }
            confirmLabel="Otkaži sijanje"
        />
    );
}

export default CancelRaisedBedFieldModal;
