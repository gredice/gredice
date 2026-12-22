import { gameBackgroundPaletteKeys } from '@gredice/js/gameBackground';
import { getDefaultGardenBlockRotation } from '@gredice/js/gardenBlockDefaultRotation';
import {
    canStackBlockOnBlock,
    type GardenBlockGridPosition,
    getEffectiveGardenStackBlockHeight,
    getGardenBlockFootprintOffsets,
    isWaterBlockName,
} from '@gredice/js/gardenBlocks';
import { physicalBedSlot } from '@gredice/js/raisedBeds';
import {
    getSandboxPlacementAttributes,
    type LocalSandboxBlockName,
    localSandboxBlockNames,
} from '@gredice/js/sandboxBlocks';
import { normalizeWoodenSignMessage } from '@gredice/js/woodenSign';
import { z } from 'zod';

export const farmSurroundings = {
    MulchCoconut: 'Kokosov malč',
    Fence: 'Ograda',
    FenceGate: 'Vrata',
    WhiteFence: 'Bijela ograda',
    WhiteFenceGate: 'Bijela vrata',
    StoneFence: 'Kamena ograda',
    StoneFenceGate: 'Kamena vrata',
    PolishedStoneFence: 'Glatka ograda',
    PolishedStoneFenceGate: 'Glatka vrata',
    StoneWalkway: 'Kamena staza',
    WoodenWalkway: 'Drvena staza',
    Tree: 'Stablo',
    Pine: 'Bor',
    Bush: 'Grm',
    WaterWell: 'Bunar',
    Composter: 'Komposter',
    WoodenBench: 'Klupa',
    EnamelGardenLamp: 'Svjetiljka',
    FireflyJar: 'Krijesnice',
    DoubleGardenLightPole: 'Dvostruka svjetiljka',
    HazelLightArch: 'Svjetlosni luk',
    RoofTileLantern: 'Fenjer od crijepa',
    WickerGardenLantern: 'Pleteni fenjer',
    WoodenHandLantern: 'Drveni fenjer',
    MoonRainBarrel: 'Bačva za kišu',
    Tulip: 'Tulipan',
    Sunflower: 'Suncokret',
    Rose: 'Ruža',
    DeadTreeStump: 'Panj',
    DeadTreeTall: 'Suho stablo',
    StoneSmall: 'Kamenčić',
    StoneMedium: 'Kamen',
    StoneLarge: 'Stijena',
    WateringCan: 'Kanta za zalijevanje',
    Bucket: 'Kanta',
    PaintRoller: 'Valjak',
    ShovelSmall: 'Lopatica',
    GardenScarecrow: 'Strašilo',
    HarvestCrate: 'Sanduk',
    LeafRake: 'Grablje',
    Stool: 'Stolac',
    BirdHouse: 'Kućica za ptice',
    ChickenCoop: 'Kokošinjac',
    RabbitHutch: 'Kućica za kuniće',
    DogHouse: 'Kućica za psa',
    PigletPen: 'Svinjac',
    GoatShelter: 'Kućica za koze',
    Shade: 'Sjenilo',
    PotRoundedBowl: 'Okrugla posuda',
    PotHourglass: 'Visoka posuda',
    PotLowBowl: 'Niska posuda',
};

export const farmGround = {
    Block_Grass: 'Trava',
    Block_Ground: 'Zemlja',
    Block_Dry_Ground: 'Suha zemlja',
    Block_Swamp_Ground: 'Močvarno tlo',
    Block_Gravel: 'Šljunak',
    Block_Sand: 'Pijesak',
    Block_Stone: 'Kameno tlo',
    Block_Polished_Stone: 'Glatki kamen',
    Block_Snow: 'Snijeg',
    Block_Water: 'Voda',
};

// Bound the amount of terrain a single mistyped or sparse identifier can create.
const maxBeds = 1000;
// Leave room for both side runs and the bottom fence on the longest plot.
const maxSurroundings = 1000 + 2 * maxBeds + 32;
const maxTerrainLayers = 16000;
const side = 5;
const bottom = 4;
const cell = {
    x: z.int(),
    y: z.int(),
};
const position = {
    ...cell,
    rotation: z.int().min(0).max(3),
};

const catalogue = new Map<
    string,
    ReturnType<typeof getSandboxPlacementAttributes>
>();
for (const name of localSandboxBlockNames) {
    catalogue.set(name, getSandboxPlacementAttributes(name));
}

type Surface = `Block_${string}` | 'MulchCoconut';
type Surrounding = Exclude<
    LocalSandboxBlockName,
    `Block_${string}` | 'Raised_Bed' | 'GardenBox'
>;

export function isFarmGround(name: string): name is Surface {
    return (
        name === 'MulchCoconut' ||
        (name.startsWith('Block_') && catalogue.has(name))
    );
}
export function isFarmProp(name: string): name is Surrounding {
    return (
        catalogue.has(name) &&
        !name.startsWith('Block_') &&
        name !== 'Raised_Bed' &&
        name !== 'GardenBox'
    );
}

const blockId = z
    .string()
    .min(1)
    .max(160)
    .refine((id) => !id.startsWith('bed-') && !id.startsWith('ground-'));
const surface = {
    name: z.custom<Surface>(
        (value) => typeof value === 'string' && isFarmGround(value),
    ),
    rotation: position.rotation.optional(),
    id: blockId.optional(),
};
const prop = z
    .strictObject({
        ...position,
        name: z.custom<Surrounding>(
            (value) => typeof value === 'string' && isFarmProp(value),
        ),
        id: blockId.optional(),
        variant: z.int().nonnegative().optional(),
        message: z.string().max(256).optional(),
    })
    .refine((value) => {
        if (value.message === undefined) return true;
        if (value.name !== 'WoodenSign') return false;
        try {
            return normalizeWoodenSignMessage(value.message) === value.message;
        } catch {
            return false;
        }
    });

export const farmLayoutSchema = z.strictObject({
    revision: z.int().nonnegative(),
    backgroundPalette: z.enum(gameBackgroundPaletteKeys).optional(),
    beds: z
        .array(
            z.strictObject({
                ...position,
                physicalId: z.string().trim().min(1).max(128),
            }),
        )
        .max(maxBeds),
    // Grass is implicit. Coconut mulch is an editable cover above a base tile.
    terrain: z
        .array(
            z.strictObject({
                ...cell,
                ...surface,
                under: z.array(z.strictObject(surface)).max(31).optional(),
            }),
        )
        .max(10000)
        .optional(),
    surroundings: z.array(prop).max(maxSurroundings),
});
export type FarmLayout = z.infer<typeof farmLayoutSchema>;
export type FarmBed = FarmLayout['beds'][number];
export type FarmProp = FarmLayout['surroundings'][number];
export type FarmPiece = FarmBed | FarmProp;

export function farmBounds(
    {
        beds,
        surroundings,
        terrain,
    }: Pick<FarmLayout, 'beds' | 'surroundings' | 'terrain'>,
    bedCount = beds.length,
) {
    // When the existing plot was full, keep the extra row used by new beds.
    const top = 1 - 3 * Math.max(2, Math.ceil(bedCount / 3));
    return {
        minX: -side,
        maxX: side,
        minY: Math.min(
            top,
            ...beds.map((bed) => bed.y),
            ...surroundings.map((prop) => prop.y),
            ...(terrain ?? []).map((tile) => tile.y),
        ),
        maxY: bottom,
    };
}

export function farmPieceCells(piece: FarmPiece) {
    const offsets = getGardenBlockFootprintOffsets(
        {
            attributes:
                'physicalId' in piece
                    ? { spanDepth: 2 }
                    : catalogue.get(piece.name),
        },
        piece.rotation,
    );
    return offsets.map(({ x, y }) => ({ x: x + piece.x, y: y + piece.y }));
}

export function farmCellKey({ x, y }: GardenBlockGridPosition) {
    return `${x},${y}`;
}

function canPlace(
    piece: FarmPiece,
    bounds: ReturnType<typeof farmBounds>,
    occupied: Set<string>,
) {
    return farmPieceCells(piece).every(
        (cell) =>
            cell.x >= bounds.minX &&
            cell.x <= bounds.maxX &&
            cell.y >= bounds.minY &&
            cell.y <= bounds.maxY &&
            !occupied.has(farmCellKey(cell)),
    );
}

export function isFarmPlacementValid(
    { beds, surroundings, terrain }: FarmLayout,
    plot: FarmLayout,
) {
    if (surroundings.length > maxSurroundings) return false;
    const occupied = new Set<string>();
    const bounds = farmBounds(plot);
    const ground = new Map<string, { name: string; height: number }>();
    const blockIds = new Set<string>();
    let layerCount = 0;
    for (const tile of terrain ?? []) {
        const key = farmCellKey(tile);
        if (
            ground.has(key) ||
            tile.x < bounds.minX ||
            tile.x > bounds.maxX ||
            tile.y < bounds.minY ||
            tile.y > bounds.maxY
        )
            return false;
        let height = 0;
        let supportBlockName: string | undefined;
        const layers = [...(tile.under ?? []), tile];
        for (const [index, layer] of layers.entries()) {
            if (
                ++layerCount > maxTerrainLayers ||
                (index === 0 && layer.name === 'MulchCoconut') ||
                Boolean(layer.id) !== index > 0 ||
                (layer.id && blockIds.has(layer.id))
            )
                return false;
            if (layer.id) blockIds.add(layer.id);
            if (
                supportBlockName &&
                !canStackBlockOnBlock({
                    belowBlockName: supportBlockName,
                    belowBlockData: { attributes: { stackable: true } },
                    aboveBlockName: layer.name,
                    aboveBlockData: { attributes: catalogue.get(layer.name) },
                })
            )
                return false;
            height += getEffectiveGardenStackBlockHeight({
                // Farm treats the coconut cover as flush for multi-cell moves.
                blockHeight: layer.name === 'MulchCoconut' ? 0 : 1,
                blockName: layer.name,
                supportBlockName,
            });
            supportBlockName = layer.name;
        }
        ground.set(key, { name: tile.name, height });
    }
    for (const piece of [...beds, ...surroundings]) {
        if (!canPlace(piece, bounds, occupied)) return false;
        if ('id' in piece && piece.id) {
            if (blockIds.has(piece.id)) return false;
            blockIds.add(piece.id);
        }
        let base: number | undefined;
        for (const cell of farmPieceCells(piece)) {
            const key = farmCellKey(cell);
            const tile = ground.get(key);
            const height = tile?.height ?? 1;
            if (base !== undefined && height !== base) return false;
            base = height;
            if (
                !canStackBlockOnBlock({
                    aboveBlockName:
                        'physicalId' in piece ? 'Raised_Bed' : piece.name,
                    aboveBlockData:
                        'physicalId' in piece
                            ? undefined
                            : { attributes: catalogue.get(piece.name) },
                    belowBlockName: tile?.name ?? 'Block_Grass',
                    belowBlockData: { attributes: { stackable: true } },
                })
            )
                return false;
            occupied.add(key);
        }
    }
    return true;
}

export function normalizePhysicalId(id: string) {
    const number = Number(id);
    return Number.isSafeInteger(number) && number > 0
        ? String(number)
        : id.trim();
}

function defaultBed(physicalId: string, slot: number): FarmBed {
    const { column, rowFromBottom } = physicalBedSlot(slot);
    return {
        physicalId,
        x: (column - 2) * 2,
        y: 0 - 3 * rowFromBottom,
        rotation: 0,
    };
}

type TerrainTile = NonNullable<FarmLayout['terrain']>[number];

function isDefaultMulch(tile: TerrainTile) {
    return (
        tile.name === 'MulchCoconut' &&
        tile.id === `mulch-${farmCellKey(tile)}` &&
        tile.under?.length === 1 &&
        tile.under[0].name === 'Block_Ground'
    );
}

/** Give both halves of each new bed dirt and leave one shared ring of
 * coconut mulch around them. Preserve painted terrain and placed objects. */
function landscapeBeds(
    added: FarmBed[],
    terrain: FarmLayout['terrain'],
    occupied: Set<string>,
    bounds: ReturnType<typeof farmBounds>,
) {
    if (!added.length) return terrain;
    const tiles = new Map(terrain?.map((tile) => [farmCellKey(tile), tile]));
    // A moved cover keeps its game ID. Leave its old location alone.
    const existingIds = new Set(
        terrain?.flatMap((tile) =>
            [...(tile.under ?? []), tile].map((layer) => layer.id),
        ),
    );
    for (const cell of added.flatMap(farmPieceCells)) {
        const key = farmCellKey(cell);
        const tile = tiles.get(key);
        if (!tile || isDefaultMulch(tile)) {
            tiles.set(key, { ...cell, name: 'Block_Ground' });
        }
        for (
            let y = Math.max(bounds.minY, cell.y - 1);
            y <= Math.min(bounds.maxY, cell.y + 1);
            y++
        ) {
            for (
                let x = Math.max(bounds.minX, cell.x - 1);
                x <= Math.min(bounds.maxX, cell.x + 1);
                x++
            ) {
                const neighbor = farmCellKey({ x, y });
                const id = `mulch-${neighbor}`;
                if (
                    occupied.has(neighbor) ||
                    tiles.has(neighbor) ||
                    existingIds.has(id)
                )
                    continue;
                tiles.set(neighbor, {
                    x,
                    y,
                    name: 'MulchCoconut',
                    id,
                    under: [{ name: 'Block_Ground' }],
                });
            }
        }
    }
    return [...tiles.values()];
}

/** Saved slots belong to the farm, independent of changes in tenancy or logical bed IDs. */
export function resolveFarmLayout(
    records: { physicalId: string | null; status: string }[],
    saved?: FarmLayout,
) {
    const active = new Set<string>();
    const ids = new Set<string>();
    for (const record of records) {
        const id = normalizePhysicalId(record.physicalId ?? '');
        if (!id) continue;
        ids.add(id);
        if (record.status === 'active') active.add(id);
    }
    const beds = saved?.beds.slice() ?? [];
    const surroundings =
        saved?.surroundings.slice() ??
        ([
            { name: 'Pine', x: -4, y: 1, rotation: 0 },
            { name: 'WaterWell', x: 4, y: 1, rotation: 0 },
        ] satisfies FarmProp[]);
    const placed = new Set(beds.map((bed) => bed.physicalId));
    for (const id of placed) ids.add(id);
    let highest = 0;
    const other: string[] = [];
    for (const id of ids) {
        const number = Number(id);
        if (Number.isSafeInteger(number) && number > 0)
            highest = Math.max(highest, number);
        else other.push(id);
    }
    if (highest + other.length > maxBeds || other.some((id) => id.length > 128))
        return null;
    const slots = Array.from({ length: highest }, (_, i) => String(i + 1));
    slots.push(
        ...other.sort((a, b) => a.localeCompare(b, 'hr', { numeric: true })),
    );
    const terrain = saved?.terrain;
    const bounds = farmBounds({ beds, surroundings, terrain }, slots.length);
    const previousTop = saved ? farmBounds(saved).minY : undefined;
    const occupied = new Set(
        [...beds, ...surroundings].flatMap(farmPieceCells).map(farmCellKey),
    );
    for (const tile of terrain ?? []) {
        if (
            isWaterBlockName(tile.name) ||
            (tile.under?.length && !isDefaultMulch(tile))
        )
            occupied.add(farmCellKey(tile));
    }
    const blocked: FarmBed[] = [];
    const added: FarmBed[] = [];
    function add(bed: FarmBed) {
        beds.push(bed);
        added.push(bed);
        for (const cell of farmPieceCells(bed)) occupied.add(farmCellKey(cell));
    }
    for (const [index, id] of slots.entries()) {
        if (placed.has(id)) continue;
        const bed = defaultBed(id, index + 1);
        if (canPlace(bed, bounds, occupied)) add(bed);
        else blocked.push(bed);
    }
    // Reserve all unobstructed defaults first. Keep a farmer's work in place
    // even when a new bed's usual spot already contains a moved piece.
    for (const bed of blocked) {
        let alternative: FarmBed | undefined;
        for (let y = bounds.maxY - 1; y >= bounds.minY; y--) {
            for (let x = bounds.maxX; x >= bounds.minX; x--) {
                const candidate = { ...bed, x, y };
                if (
                    canPlace(candidate, bounds, occupied) &&
                    (!alternative ||
                        Math.abs(x - bed.x) + Math.abs(y - bed.y) <
                            Math.abs(alternative.x - bed.x) +
                                Math.abs(alternative.y - bed.y))
                )
                    alternative = candidate;
            }
        }
        if (!alternative) {
            bounds.minY -= 3;
            alternative = { ...bed, y: bounds.minY };
        }
        add(alternative);
    }
    // Extend only the newly opened edge. Never reconstruct deleted fence
    // segments or fill openings a farmer made in an existing layout.
    function fence(x: number, y: number) {
        const key = farmCellKey({ x, y });
        if (occupied.has(key)) return;
        surroundings.push({
            name: 'Fence',
            x,
            y,
            rotation: getDefaultGardenBlockRotation('Fence'),
        });
        occupied.add(key);
    }
    if (!saved) {
        for (let x = bounds.minX; x <= bounds.maxX; x++) fence(x, bounds.maxY);
    }
    for (const x of [bounds.minX, bounds.maxX]) {
        if (
            previousTop !== undefined &&
            !surroundings.some(
                (item) =>
                    item.name === 'Fence' &&
                    item.x === x &&
                    item.y === previousTop,
            )
        )
            continue;
        for (let y = bounds.minY; y < (previousTop ?? bounds.maxY); y++)
            fence(x, y);
    }
    const newTerrain = landscapeBeds(added, terrain, occupied, bounds);
    return {
        layout: {
            revision: saved?.revision ?? 0,
            ...(saved?.backgroundPalette && {
                backgroundPalette: saved.backgroundPalette,
            }),
            beds,
            surroundings,
            ...(newTerrain && { terrain: newTerrain }),
        },
        activeIds: [...active],
    };
}
