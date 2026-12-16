import type { GameAssetName } from '../../data/gameAssetModels.generated';
import type { ModelLodBudget } from '../modelLodTopology';
import { modelLodTierWidestPixels } from './modelLod';

type ModelLodTierProfile = {
    /** How far the surface may move when the tier is drawn at its widest. */
    pixels: number;
    /** The smallest share of each piece's triangles the tier keeps. */
    ratio: number;
};
/** A model's cheaper tiers measured on screen, in CSS pixels at a detail scale of 1. */
export type ModelLodProfile = {
    medium: ModelLodTierProfile;
    far: ModelLodTierProfile;
    /**
     * Parts, by the name after the model's prefix, that keep their authored
     * geometry at every tier.
     */
    authoredParts?: readonly string[];
};

const onScreen: ModelLodProfile = {
    medium: { pixels: 2, ratio: 0.12 },
    far: { pixels: 2, ratio: 0.05 },
};
// Patches, socks and eyes are shells laid just over the coat or the face.
// What shows is where two shells cross, which moves with any change, so
// those parts and the parts under them keep their authored shape.
const layeredShells: ModelLodProfile = {
    medium: { pixels: 1, ratio: 0.12 },
    far: { pixels: 1, ratio: 0.05 },
};
// Round towers, post tops, wings and snow ridges turn boxy at 2 px when the
// model is drawn small.
const roundWhenSmall: ModelLodProfile = {
    ...onScreen,
    far: { pixels: 1, ratio: 0.05 },
};
// A basket's weave is shallow relief that 2 px flattens.
const shallowRelief: ModelLodProfile = {
    ...onScreen,
    medium: { pixels: 1, ratio: 0.12 },
};

/** Models checked at each tier against their authored look and outline. */
const onScreenModels = [
    'AutumnGarland',
    'AutumnGrassTuft',
    'AutumnLeafPileCrescent',
    'AutumnLeafPileMound',
    'AutumnSeedHeads',
    'AutumnWreathPost',
    'BaleHey',
    'BirdFeeder',
    'BirdHouse',
    'CatPillow',
    'ChickenCoop',
    'Composter',
    'CowShelter',
    'DeadTreeStump',
    'DeadTreeTall',
    'DesertStoneLarge',
    'DesertStoneMedium',
    'DesertStoneSmall',
    'DogHouse',
    'DoubleGardenLightPole',
    'EnamelGardenLamp',
    'FallenLog',
    'FireflyJar',
    'FishingBoat',
    'FriendlyGhost',
    'GardenBrazier',
    'GardenScarecrow',
    'GoatShelter',
    'HarvestCrate',
    'HarvestCrateOrchard',
    'HarvestWheelbarrow',
    'HazelLightArch',
    'HedgehogShelter',
    'HorseStable',
    'IceCreamCart',
    'LeafRake',
    'LemonadeStand',
    'PaintRoller',
    'PigletPen',
    'RabbitHutch',
    'RoofTileLantern',
    'Rose',
    'SeedDryingRack',
    'SheepFold',
    'StackedFirewood',
    'StoneLarge',
    'StoneMedium',
    'StoneSmall',
    'Stool',
    'SupportedCobweb',
    'WaterWell',
    'WhiteFenceGate',
    'WinterBerryShrub',
    'WinterHollowTree',
    'WinterIceLantern',
    'WinterLicitarStand',
    'WinterPostbox',
    'WinterSkis',
    'WinterSledTrack',
    'WinterSledTrackCurve',
    'WinterSledTrack_Angle',
    'WinterSnowdrops',
    'WinterWheat',
    'WinterWheelbarrow',
    'WoodenHandLantern',
    'WoodlandAcorns',
    'WoodlandConkers',
    'WoodlandMushroomBasket',
    'WoodlandMushrooms',
] satisfies GameAssetName[];

export const modelLodProfiles: Partial<Record<GameAssetName, ModelLodProfile>> =
    {
        ...Object.fromEntries(onScreenModels.map((name) => [name, onScreen])),
        Horse: {
            ...layeredShells,
            authoredParts: [
                'Body',
                'PintoPatch',
                'Head',
                'Blaze',
                'LowerLeg',
                'Sock',
            ],
        },
        WoodenRobotAvatar: {
            ...layeredShells,
            authoredParts: [
                'Head',
                'FacePanel',
                'CheekPlank',
                'Eye',
                'Brow',
                'Smile',
                'Blush',
            ],
        },
        SandcastleSmallA: roundWhenSmall,
        SeasonalMaple: roundWhenSmall,
        StoneFenceGate: roundWhenSmall,
        WinterGate: roundWhenSmall,
        WinterIceSwan: roundWhenSmall,
        WinterSnowBorder: roundWhenSmall,
        WinterSnowBorderCurve: roundWhenSmall,
        HarvestBasket: shallowRelief,
    };

/** Converts a profile to model units. A model drawn d pixels across shows 2r / d units per pixel. */
export function resolveModelLodBudget(
    profile: ModelLodProfile,
    radius: number,
): ModelLodBudget {
    return {
        medium: {
            ...profile.medium,
            pixel: (2 * radius) / modelLodTierWidestPixels.medium,
        },
        far: {
            ...profile.far,
            pixel: (2 * radius) / modelLodTierWidestPixels.far,
        },
    };
}
