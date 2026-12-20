import { type ReactElement, useEffect, useRef, useState } from 'react';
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
    // Which opening is showing. A write started in an earlier opening may
    // finish after the player closed it, or after they opened it again; it
    // must not close the picker or report a close a second time.
    const session = useRef({ open: defaultOpen, opening: 0 });
    // A picker replaced or taken away gets no close event: once gone, none
    // of its openings is showing.
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    /** Whether `forOpening` is the opening on screen. */
    function isShowing(forOpening: number) {
        const current = session.current;
        return (
            mounted.current && current.open && current.opening === forOpening
        );
    }

    /** Closes the picker if `forOpening` is still showing; says if it did. */
    function dismissOpening(forOpening: number) {
        if (!isShowing(forOpening)) return false;
        session.current = { ...session.current, open: false };
        setOpen(false);
        return true;
    }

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
                session.current = {
                    open: nextOpen,
                    opening: session.current.opening + (nextOpen ? 1 : 0),
                };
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
                dismiss={() => dismissOpening(opening)}
                showing={() => isShowing(opening)}
                openedByTrigger={opening > 0}
                sandboxAgeIndex={sandboxAgeIndex}
                setSandboxAgeIndex={setSandboxAgeIndex}
                pendingWrite={pendingWrite}
                runWrite={runWrite}
            />
        </GameModal>
    );
}
