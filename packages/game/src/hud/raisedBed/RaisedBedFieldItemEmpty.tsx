import { GameBasketIcon } from '@gredice/ui/GameIcons';
import { MoreHorizontal } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import type { CurrentGarden } from '../../hooks/useCurrentGarden';
import type { ShoppingCartItemData } from '../../hooks/useShoppingCart';
import {
    gameFadeOutClassName,
    gameMotionIndex,
    gamePopClassName,
} from '../../shared-ui/game-motion';
import type { RaisedBedFieldPlantHistoryEntry } from '../../utils/raisedBedFields';
import { readAdvancedSowingCartItemSelectionSummary } from './advancedSowingSubmission';
import { PlantPicker } from './PlantPicker';
import { RaisedBedFieldIconStack } from './RaisedBedFieldIconStack';
import {
    RaisedBedFieldEmptyContent,
    RaisedBedFieldItemButton,
    RaisedBedFieldPlantingLabel,
    raisedBedFieldArtClassName,
    raisedBedFieldBadgeArtClassName,
    raisedBedFieldBadgeClassName,
    raisedBedFieldBadgeGlyphClassName,
    raisedBedFieldCreamBadgeClassName,
} from './RaisedBedFieldItemButton';
import { RaisedBedFieldItemPlanted } from './RaisedBedFieldItemPlanted';
import { RaisedBedFieldOperationsModal } from './RaisedBedFieldOperationsModal';
import { RaisedBedFieldPlantHistoryModal } from './RaisedBedFieldPlantHistoryModal';
import { ScheduledSowingDateBadge } from './ScheduledSowingDateBadge';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

type CartPlantOptions = {
    scheduledDate: Date | null;
    sowingLocation: 'direct' | 'greenhouse';
};

function defaultCartPlantOptions(): CartPlantOptions {
    return {
        scheduledDate: null,
        sowingLocation: 'direct',
    };
}

function parseCartPlantOptions(
    additionalData: string | null | undefined,
): CartPlantOptions {
    if (!additionalData) {
        return defaultCartPlantOptions();
    }

    try {
        const parsed: unknown = JSON.parse(additionalData);
        if (!isRecord(parsed)) {
            return defaultCartPlantOptions();
        }

        const date =
            typeof parsed.scheduledDate === 'string'
                ? new Date(parsed.scheduledDate)
                : null;

        return {
            scheduledDate: date && !Number.isNaN(date.getTime()) ? date : null,
            sowingLocation:
                parsed.sowingLocation === 'greenhouse'
                    ? 'greenhouse'
                    : 'direct',
        };
    } catch {
        return defaultCartPlantOptions();
    }
}

export function RaisedBedFieldItemEmpty({
    raisedBed,
    cartPlantItem,
    gardenId,
    isCartPending,
    plantHistory = [],
    plantHistoryLeaving = false,
    raisedBedId,
    positionIndex,
    isDragging,
    plantingRow,
}: {
    raisedBed: CurrentGarden['raisedBeds'][number];
    raisedBedId: number;
    gardenId: number;
    cartPlantItem: ShoppingCartItemData | null;
    isCartPending: boolean;
    plantHistory?: RaisedBedFieldPlantHistoryEntry[];
    /** The earlier plants layer was turned off: their badges fade out. */
    plantHistoryLeaving?: boolean;
    positionIndex: number;
    isDragging?: boolean;
    plantingRow?: number;
}) {
    const cartPlantSortId = cartPlantItem
        ? Number(cartPlantItem.entityId)
        : null;

    const cartPlantSort = cartPlantItem?.entityData;
    const cartPlantId = cartPlantSort?.information?.plant?.id;
    const cartPlantOptions = parseCartPlantOptions(
        cartPlantItem?.additionalData,
    );
    const plantPickerProps = {
        gardenId,
        inShoppingCart: Boolean(cartPlantItem),
        positionIndex,
        raisedBedId,
        selectedPlantId: cartPlantId ?? null,
        selectedPlantOptions: cartPlantOptions,
        selectedSortId: cartPlantSortId,
        selectedCartItemId: cartPlantItem?.id,
    };
    const primaryPlantPickerProps = readAdvancedSowingCartItemSelectionSummary(
        cartPlantItem,
    )
        ? { gardenId, positionIndex, raisedBedId }
        : plantPickerProps;
    // A plant added while the bed is open (picked, sown by quick sowing or
    // dragged here) pops onto its field, then its basket badge follows. The
    // plants already here when the field appeared arrived with the bed.
    const [cartItemIdAtMount] = useState(cartPlantItem?.id ?? null);
    const plantArrived =
        cartPlantItem !== null && cartPlantItem.id !== cartItemIdAtMount;
    const visiblePlantHistory = plantHistory.slice(-2);
    const shouldShowAllPlantHistory = plantHistory.length > 2;

    const isLoading = isCartPending;
    if (isLoading) {
        return (
            <RaisedBedFieldItemButton
                isLoading={true}
                positionIndex={positionIndex}
            />
        );
    }

    return (
        <div className="relative size-full">
            <PlantPicker
                raisedBed={raisedBed}
                trigger={
                    <RaisedBedFieldItemButton
                        aria-label={
                            cartPlantItem
                                ? `U košari: ${cartPlantItem.shopData.name ?? 'sadnja'} · Polje ${positionIndex + 1}`
                                : `Posij biljku na polju ${positionIndex + 1}`
                        }
                        appearance={cartPlantItem ? 'draft' : 'empty'}
                        isLoading={isLoading}
                        positionIndex={positionIndex}
                        data-dragging={isDragging ? 'true' : undefined}
                        data-position-index={positionIndex}
                        data-raised-bed-id={raisedBedId}
                        data-raised-bed-plant-picker-trigger="true"
                    >
                        {(isLoading || !cartPlantItem) && (
                            <RaisedBedFieldEmptyContent
                                plantingRow={plantingRow}
                            />
                        )}
                        {!isLoading && cartPlantItem && (
                            <>
                                <PlantOrSortImage
                                    plantSort={cartPlantSort}
                                    alt={
                                        cartPlantItem.shopData.name ??
                                        'Nepoznato'
                                    }
                                    className={cx(
                                        raisedBedFieldArtClassName,
                                        plantArrived && gamePopClassName,
                                    )}
                                    style={
                                        plantArrived
                                            ? gameMotionIndex(positionIndex)
                                            : undefined
                                    }
                                    width={52}
                                    height={52}
                                />
                                {cartPlantOptions.scheduledDate && (
                                    <ScheduledSowingDateBadge
                                        date={cartPlantOptions.scheduledDate}
                                        provisional
                                    />
                                )}
                                <RaisedBedFieldPlantingLabel state="draft" />
                            </>
                        )}
                    </RaisedBedFieldItemButton>
                }
                {...primaryPlantPickerProps}
            />
            <RaisedBedFieldIconStack>
                {plantingRow === undefined && raisedBed.status === 'active' && (
                    <RaisedBedFieldOperationsModal
                        gardenId={gardenId}
                        positionIndex={positionIndex}
                        raisedBedId={raisedBedId}
                    />
                )}
                {shouldShowAllPlantHistory && (
                    <RaisedBedFieldPlantHistoryModal
                        entries={plantHistory}
                        raisedBedId={raisedBedId}
                        trigger={
                            <button
                                type="button"
                                aria-hidden={
                                    plantHistoryLeaving ? true : undefined
                                }
                                className={cx(
                                    raisedBedFieldCreamBadgeClassName,
                                    plantHistoryLeaving && gameFadeOutClassName,
                                )}
                                inert={plantHistoryLeaving ? true : undefined}
                                title={`Povijest biljaka (${plantHistory.length})`}
                                aria-label={`Prikaži povijest biljaka za polje ${positionIndex + 1}`}
                                onPointerDown={(event) =>
                                    event.stopPropagation()
                                }
                                onClick={(event) => event.stopPropagation()}
                                onKeyDown={(event) => event.stopPropagation()}
                            >
                                <MoreHorizontal
                                    className={
                                        raisedBedFieldBadgeGlyphClassName
                                    }
                                />
                            </button>
                        }
                    />
                )}
                {visiblePlantHistory.map((historyEntry) => (
                    <RaisedBedFieldItemPlanted
                        raisedBed={raisedBed}
                        gardenId={gardenId}
                        key={
                            historyEntry.plantPlaceEventId ??
                            `${historyEntry.positionIndex}-${historyEntry.plantSortId}`
                        }
                        fieldOverride={historyEntry}
                        isHistorical
                        leaving={plantHistoryLeaving}
                        positionIndex={positionIndex}
                        raisedBedId={raisedBedId}
                        triggerVariant="avatar"
                    />
                ))}
                {cartPlantItem && (
                    <PlantPicker
                        raisedBed={raisedBed}
                        trigger={
                            <button
                                type="button"
                                className={cx(
                                    raisedBedFieldBadgeClassName,
                                    plantArrived && gamePopClassName,
                                )}
                                style={
                                    plantArrived
                                        ? gameMotionIndex(positionIndex + 6)
                                        : undefined
                                }
                                data-tone="carrot"
                                title="U košarici"
                                aria-label="Otvori sadnju u košarici"
                                onPointerDown={(event) =>
                                    event.stopPropagation()
                                }
                                onKeyDown={(event) => event.stopPropagation()}
                            >
                                <GameBasketIcon
                                    aria-hidden
                                    className={raisedBedFieldBadgeArtClassName}
                                />
                            </button>
                        }
                        {...plantPickerProps}
                    />
                )}
            </RaisedBedFieldIconStack>
        </div>
    );
}
