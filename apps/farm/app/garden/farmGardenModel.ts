import type {
    GardenStack,
    PublicGardenStack,
    RenderOnlyPlants,
} from '@gredice/game/layout-viewer';
import {
    type GardenBlockGridPosition,
    normalizeGardenBlockRotation,
} from '@gredice/js/gardenBlocks';
import type { FarmCrops } from '@gredice/storage';
import {
    type FarmLayout,
    type FarmPiece,
    farmBounds,
    farmCellKey,
    farmGround,
    farmPieceCells,
    farmSurroundings,
    isFarmGround,
    isFarmPlacementValid,
    isFarmProp,
} from '@gredice/storage/farmLayout';

export const farmItems = { ...farmSurroundings, ...farmGround };

// Map the saved grid to game coordinates and back independently of the camera.
// Beds 1–3 run along +X and each subsequent row advances along +Z.
export function farmSceneCell({ x, y }: GardenBlockGridPosition) {
    return { x: 0 - x, y: 0 - y };
}

function bedBlockId(physicalId: string) {
    return `bed-${physicalId}`;
}

export function farmPlants(
    farmId: number,
    layout: FarmLayout,
    crops: FarmCrops,
): RenderOnlyPlants {
    const beds = new Map(layout.beds.map((bed) => [bed.physicalId, bed]));
    return {
        visuals: crops.visuals,
        garden: {
            id: farmId,
            raisedBeds: crops.beds.map(({ physicalId, ...bed }) => ({
                ...bed,
                status: 'active',
                blockId: bedBlockId(physicalId),
                orientation:
                    (beds.get(physicalId)?.rotation ?? 0) % 2
                        ? 'horizontal'
                        : 'vertical',
            })),
        },
    };
}

export function farmPlot(layout: FarmLayout) {
    const { minX, maxX, minY, maxY } = farmBounds(layout);
    const anchors = new Map<string, FarmPiece>();
    const stacks: PublicGardenStack[] = [];
    const ground = new Map(
        layout.terrain?.map((tile) => [farmCellKey(tile), tile]),
    );
    const bedNumbers = new Map(
        layout.beds.map(({ physicalId }) => [
            bedBlockId(physicalId),
            physicalId,
        ]),
    );
    for (const piece of [...layout.beds, ...layout.surroundings]) {
        // Game footprints grow from their minimum coordinates.
        const anchor = farmPieceCells(piece).at(-1);
        if (anchor) anchors.set(farmCellKey(anchor), piece);
    }
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const key = farmCellKey({ x, y });
            const piece = anchors.get(key);
            const tile = ground.get(key);
            const blocks: PublicGardenStack['blocks'] = [
                ...(tile?.under ?? []),
                tile,
            ].map((layer) => ({
                id: layer?.id ?? `ground-${key}`,
                name: layer?.name ?? 'Block_Grass',
                rotation: layer?.rotation ?? 0,
            }));
            if (piece) {
                blocks.push(
                    'physicalId' in piece
                        ? {
                              id: bedBlockId(piece.physicalId),
                              name: 'Raised_Bed',
                              rotation: piece.rotation,
                          }
                        : {
                              id: piece.id ?? `prop-${key}`,
                              variant: piece.variant,
                              message: piece.message,
                              name: piece.name,
                              rotation: piece.rotation,
                          },
                );
            }
            stacks.push({ ...farmSceneCell({ x, y }), blocks });
        }
    }
    return { stacks, bedNumbers };
}

// Keep physical identifiers separate from the game's editable block IDs.
// The game anchors a rotated footprint at its minimum X/Z. Farm's axes run
// the other way, so its anchor is the opposite corner.
export function layoutFromGame(
    layout: FarmLayout,
    stacks: GardenStack[],
    backgroundPalette = layout.backgroundPalette,
): FarmLayout | null {
    const beds = new Map(
        layout.beds.map((bed) => [bedBlockId(bed.physicalId), bed]),
    );
    const moved = new Map<string, FarmLayout['beds'][number]>();
    const surroundings: FarmLayout['surroundings'] = [];
    const terrain: NonNullable<FarmLayout['terrain']> = [];
    for (const { position, blocks } of stacks) {
        if (!blocks.length) continue;
        const cell = farmSceneCell({ x: position.x, y: position.z });
        const key = farmCellKey(cell);
        if (blocks[0].id !== `ground-${key}`) return null;
        const layers = [];
        let hasPiece = false;
        for (const block of blocks) {
            const { id, name } = block;
            // Game counts every turn. Farm saves the equivalent orientation.
            const rotation = normalizeGardenBlockRotation(block.rotation);
            if (hasPiece) return null;
            if (isFarmGround(name)) {
                const layer = {
                    name,
                    ...(rotation && { rotation }),
                    ...(id !== `ground-${key}` && { id }),
                };
                layers.push(layer);
                continue;
            }
            if (!layers.length) return null;
            hasPiece = true;
            const bed = beds.get(id);
            if (name === 'Raised_Bed') {
                if (!bed || moved.has(id)) return null;
                const offsets = farmPieceCells({
                    ...bed,
                    x: 0,
                    y: 0,
                    rotation,
                });
                const corner = offsets.at(-1);
                if (!corner) return null;
                moved.set(id, {
                    ...bed,
                    rotation,
                    x: cell.x - corner.x,
                    y: cell.y - corner.y,
                });
            } else if (isFarmProp(name)) {
                const piece = {
                    name,
                    id,
                    rotation,
                    x: 0,
                    y: 0,
                    ...(block.variant != null && { variant: block.variant }),
                    ...(block.message && { message: block.message }),
                };
                const corner = farmPieceCells(piece).at(-1);
                if (!corner) return null;
                surroundings.push({
                    ...piece,
                    x: cell.x - corner.x,
                    y: cell.y - corner.y,
                });
            } else return null;
        }
        const top = layers.pop();
        if (
            top &&
            (layers.length ||
                top.name !== 'Block_Grass' ||
                top.rotation ||
                top.id)
        ) {
            terrain.push({
                ...cell,
                ...top,
                ...(layers.length && { under: layers }),
            });
        }
    }
    if (moved.size !== beds.size) return null;
    const next = {
        revision: layout.revision,
        ...(backgroundPalette && { backgroundPalette }),
        beds: layout.beds.map(
            (bed) => moved.get(bedBlockId(bed.physicalId)) ?? bed,
        ),
        surroundings,
        terrain,
    };
    return isFarmPlacementValid(next, layout) ? next : null;
}
