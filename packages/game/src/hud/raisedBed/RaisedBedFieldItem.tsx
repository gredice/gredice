import { ADVANCED_SOWING_MAX_PLANTINGS_PER_FIELD } from '@gredice/js/plants';
import { useEffect } from 'react';
import type { CurrentGarden } from '../../hooks/useCurrentGarden';
import type { ShoppingCartItemData } from '../../hooks/useShoppingCart';
import { useGamePresence } from '../../shared-ui/game-motion';
import {
    normalizeRaisedBedFieldTab,
    useRaisedBedCloseupParams,
} from '../../useUrlState';
import {
    findRaisedBedOccupiedField,
    getRaisedBedFieldPlantHistory,
} from '../../utils/raisedBedFields';
import {
    RaisedBedFieldEmptyContent,
    RaisedBedFieldItemButton,
} from './RaisedBedFieldItemButton';
import { RaisedBedFieldItemEmpty } from './RaisedBedFieldItemEmpty';
import { RaisedBedFieldItemPlanted } from './RaisedBedFieldItemPlanted';

export function RaisedBedFieldItem({
    raisedBed,
    isGardenLoading,
    cartPlantItem,
    gardenId,
    isCartPending,
    raisedBedId,
    showPlantHistoryBadges = true,
    positionIndex,
    isDragging,
    plantingCount = 0,
    plantingRow,
    detailsHandledByOverlay = false,
}: {
    raisedBed: CurrentGarden['raisedBeds'][number] | undefined;
    isGardenLoading: boolean;
    raisedBedId: number;
    gardenId: number;
    cartPlantItem: ShoppingCartItemData | null;
    isCartPending: boolean;
    showPlantHistoryBadges?: boolean;
    positionIndex: number;
    isDragging?: boolean;
    plantingCount?: number;
    /** Display row in planting mode, omitted while tending. */
    plantingRow?: number;
    detailsHandledByOverlay?: boolean;
}) {
    const [fieldDetailsParams, setFieldDetailsParams] =
        useRaisedBedCloseupParams();
    const fieldDetailsParam = fieldDetailsParams.polje;

    const field = findRaisedBedOccupiedField(raisedBed?.fields, positionIndex);
    const plantHistory = getRaisedBedFieldPlantHistory(
        raisedBed?.fields,
        positionIndex,
    );
    // Turned off, the earlier plants fade out before they go.
    const historyLayer = useGamePresence(showPlantHistoryBadges);
    const visiblePlantHistory = historyLayer.present ? plantHistory : [];
    const plantHistoryLeaving = historyLayer.exiting;
    const hasField = Boolean(field);
    const focusedPositionIndex =
        typeof fieldDetailsParam === 'number' && fieldDetailsParam > 0
            ? fieldDetailsParam - 1
            : null;
    const isFieldDetailsFocused =
        !detailsHandledByOverlay && focusedPositionIndex === positionIndex;
    const focusedHistoryEntry =
        isFieldDetailsFocused && !hasField && plantHistory.length > 0
            ? plantHistory[plantHistory.length - 1]
            : null;

    useEffect(() => {
        if (
            !isFieldDetailsFocused ||
            isGardenLoading ||
            hasField ||
            focusedHistoryEntry
        ) {
            return;
        }

        void setFieldDetailsParams({
            polje: null,
            'polje-kartica': null,
        });
    }, [
        focusedHistoryEntry,
        hasField,
        isFieldDetailsFocused,
        isGardenLoading,
        setFieldDetailsParams,
    ]);

    function handleFieldDetailsOpenChange(open: boolean) {
        if (!open && isFieldDetailsFocused) {
            void setFieldDetailsParams({
                polje: null,
                'polje-kartica': null,
            });
        }
    }

    if (!raisedBed) {
        return null;
    }

    if (isGardenLoading) {
        return (
            <RaisedBedFieldItemButton
                isLoading={true}
                positionIndex={positionIndex}
            />
        );
    }

    const plantingMode = plantingRow !== undefined;
    const plantingLimitReached =
        plantingCount >= ADVANCED_SOWING_MAX_PLANTINGS_PER_FIELD;

    if (plantingMode && !plantingLimitReached) {
        return (
            <RaisedBedFieldItemEmpty
                raisedBed={raisedBed}
                cartPlantItem={cartPlantItem}
                gardenId={gardenId}
                plantHistory={visiblePlantHistory}
                plantHistoryLeaving={plantHistoryLeaving}
                isCartPending={isCartPending}
                raisedBedId={raisedBedId}
                positionIndex={positionIndex}
                isDragging={isDragging}
                plantingRow={plantingRow}
            />
        );
    }

    if (plantingMode && plantingLimitReached && !hasField) {
        return (
            <RaisedBedFieldItemButton
                aria-label={`Polje ${positionIndex + 1} već ima dvije sadnje`}
                disabled
                positionIndex={positionIndex}
                title="Polje već ima dvije sadnje"
            >
                <RaisedBedFieldEmptyContent
                    label={null}
                    plantingRow={plantingRow}
                />
            </RaisedBedFieldItemButton>
        );
    }

    if (!plantingMode && plantingCount > 0 && !hasField && !cartPlantItem) {
        return (
            <RaisedBedFieldItemButton
                aria-label={`Polje ${positionIndex + 1} sadrži naprednu sjetvu`}
                disabled
                positionIndex={positionIndex}
            />
        );
    }

    if (!hasField) {
        return (
            <>
                <RaisedBedFieldItemEmpty
                    raisedBed={raisedBed}
                    cartPlantItem={cartPlantItem}
                    gardenId={gardenId}
                    plantHistory={visiblePlantHistory}
                    plantHistoryLeaving={plantHistoryLeaving}
                    isCartPending={isCartPending}
                    raisedBedId={raisedBedId}
                    positionIndex={positionIndex}
                    isDragging={isDragging}
                />
                {focusedHistoryEntry && (
                    <RaisedBedFieldItemPlanted
                        raisedBed={raisedBed}
                        gardenId={gardenId}
                        fieldOverride={focusedHistoryEntry}
                        isHistorical
                        onOpenChange={handleFieldDetailsOpenChange}
                        open
                        requestedTab={normalizeRaisedBedFieldTab(
                            fieldDetailsParams['polje-kartica'],
                        )}
                        positionIndex={positionIndex}
                        raisedBedId={raisedBedId}
                        triggerOverride={null}
                        triggerVariant="avatar"
                    />
                )}
            </>
        );
    }

    return (
        <RaisedBedFieldItemPlanted
            raisedBed={raisedBed}
            gardenId={gardenId}
            onOpenChange={
                isFieldDetailsFocused ? handleFieldDetailsOpenChange : undefined
            }
            open={isFieldDetailsFocused ? true : undefined}
            requestedTab={
                isFieldDetailsFocused
                    ? normalizeRaisedBedFieldTab(
                          fieldDetailsParams['polje-kartica'],
                      )
                    : undefined
            }
            plantHistory={visiblePlantHistory}
            plantHistoryLeaving={plantHistoryLeaving}
            raisedBedId={raisedBedId}
            positionIndex={positionIndex}
        />
    );
}
