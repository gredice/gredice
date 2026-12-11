import { type ReactElement, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import type { CurrentGarden } from '../../hooks/useCurrentGarden';
import { GameModal } from '../../shared-ui/game-modal';
import {
    defaultSandboxAgeIndex,
    type PlantPickerOptions,
    RaisedBedPlantPickerForm,
} from './RaisedBedPlantPicker';

export type PlantPickerProps = {
    raisedBed: CurrentGarden['raisedBeds'][number] | undefined;
    defaultOpen?: boolean;
    onClose?: () => void;
    positionIndex: number;
    gardenId: number;
    raisedBedId: number;
    trigger?: ReactElement;
    inShoppingCart?: boolean;
    selectedPlantId?: number | null;
    selectedSortId?: number | null;
    selectedPlantOptions?: PlantPickerOptions | null;
    selectedCartItemId?: number;
};

export function PlantPicker({
    trigger,
    defaultOpen = false,
    ...props
}: PlantPickerProps) {
    const [open, setOpen] = useState(defaultOpen);
    const [opening, setOpening] = useState(0);
    const [sandboxAgeIndex, setSandboxAgeIndex] = useState(
        defaultSandboxAgeIndex,
    );
    const [pendingWrite, setPendingWrite] = useState(false);
    const { track } = useGameAnalytics();

    async function runWrite(action: () => Promise<void>) {
        if (pendingWrite) return;
        setPendingWrite(true);
        try {
            await action();
        } finally {
            setPendingWrite(false);
        }
    }

    return (
        <GameModal
            trigger={trigger}
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen);
                if (nextOpen) {
                    setOpening((previous) => previous + 1);
                    track('game_plant_picker_opened', {
                        garden_id: props.gardenId,
                        in_shopping_cart: props.inShoppingCart,
                        position_index: props.positionIndex,
                        raised_bed_id: props.raisedBedId,
                    });
                } else {
                    props.onClose?.();
                }
            }}
            title="Sijanje biljke"
            headerDescription={
                defaultOpen
                    ? `${props.raisedBed?.name ?? 'Gredica'} · Polje ${props.positionIndex + 1}`
                    : undefined
            }
            modal={false}
            className="md:max-w-2xl"
        >
            <RaisedBedPlantPickerForm
                key={opening}
                {...props}
                defaultOpen={defaultOpen}
                dismiss={() => setOpen(false)}
                openedByTrigger={opening > 0}
                sandboxAgeIndex={sandboxAgeIndex}
                setSandboxAgeIndex={setSandboxAgeIndex}
                pendingWrite={pendingWrite}
                runWrite={runWrite}
            />
        </GameModal>
    );
}
