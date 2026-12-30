'use client';

import { createContext, useContext } from 'react';
import type { CurrentGarden } from './hooks/currentGardenData';
import type { usePlantSortVisuals } from './hooks/usePlantSortVisuals';
import type { AdvancedSowingGardenPlantingInput } from './hud/raisedBed/advancedSowingGardenVisuals';

type Bed = CurrentGarden['raisedBeds'][number];
type Field = Bed['fields'][number];

type PlantField = Pick<
    Field,
    | 'id'
    | 'active'
    | 'positionIndex'
    | 'plantSortId'
    | 'plantStatus'
    | 'plantSowDate'
> &
    Partial<
        Pick<
            Field,
            'weedState' | 'plantCycles' | 'plantDeadDate' | 'plantReadyDate'
        >
    > & {
        /** For a snapshot that carries no status history. */
        plantLastLivingStatus?: string | null;
    };

type PlantBed = Pick<Bed, 'id' | 'blockId' | 'orientation' | 'status'> &
    Partial<Pick<Bed, 'appliedOperations' | 'weedState'>> & {
        fields: PlantField[];
        plantings?: AdvancedSowingGardenPlantingInput[];
    };

export type PlantGarden = {
    id: number;
    isSandbox?: boolean;
    raisedBeds: PlantBed[];
};

/** Render a crop snapshot without loading the customer's garden or cart. */
export type RenderOnlyPlants = {
    garden: PlantGarden;
    visuals: NonNullable<ReturnType<typeof usePlantSortVisuals>['data']>;
};

export type LayoutFarm = { id: number; lat: number; lon: number };

export const GameSceneDetailContext = createContext<{
    includePendingCartPlants: boolean;
    renderDetails: boolean;
    renderOnlyPlants?: RenderOnlyPlants;
    layoutFarm?: LayoutFarm;
    /** Physical IDs by scene block, including beds without a planting record. */
    renderOnlyBedNumbers?: ReadonlyMap<string, string>;
}>({
    includePendingCartPlants: true,
    renderDetails: true,
});

export function useGameSceneDetails() {
    return useContext(GameSceneDetailContext);
}

export function usePlantSceneDetails(garden: CurrentGarden | null | undefined) {
    const { includePendingCartPlants, renderDetails, renderOnlyPlants } =
        useGameSceneDetails();
    const currentGarden: PlantGarden | null | undefined =
        renderOnlyPlants?.garden ?? garden;
    return {
        currentGarden,
        renderDetails: renderDetails || Boolean(renderOnlyPlants),
        includePendingCartPlants: includePendingCartPlants && !renderOnlyPlants,
        visuals: renderOnlyPlants?.visuals,
    };
}
