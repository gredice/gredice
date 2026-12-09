import { getBuiltInAvatarId } from '@gredice/ui/Avatar';
import type { GameAssetName } from '../../data/models';

export const defaultGardenAvatarAsset = 'FarmerAvatar';

type FlyerGardenAvatarConfig = {
    kind: 'flyer';
    wingBeat: number;
    wingSweep: number;
    wingLift: number;
    perchedWingLift: number;
};

export type BugGardenAvatarConfig =
    | FlyerGardenAvatarConfig
    | { kind: 'crawler' }
    | { kind: 'hopper' };
type GardenAvatarConfig = BugGardenAvatarConfig | { kind: 'figure' };
export type GardenAvatarKind = GardenAvatarConfig['kind'];

const figureConfig: GardenAvatarConfig = { kind: 'figure' };
const bugConfigs: Partial<Record<GameAssetName, BugGardenAvatarConfig>> = {
    BumblebeeAvatar: {
        kind: 'flyer',
        wingBeat: 30,
        wingSweep: 0.55,
        wingLift: 0.1,
        perchedWingLift: 0.1,
    },
    ButterflyAvatar: {
        kind: 'flyer',
        wingBeat: 11,
        wingSweep: 0.7,
        wingLift: 0.3,
        perchedWingLift: 0.9,
    },
    LadybugAvatar: { kind: 'crawler' },
    GardenFrogAvatar: { kind: 'hopper' },
};

export function getGardenAvatarConfig(
    assetName: GameAssetName,
): GardenAvatarConfig {
    return bugConfigs[assetName] ?? figureConfig;
}

export const gardenAvatarAssetsById: ReadonlyMap<string, GameAssetName> =
    new Map([
        ['farmer-male', defaultGardenAvatarAsset],
        ['farmer-female', 'FarmerFemaleAvatar'],
        ['bearded-farmer', 'BeardedFarmerAvatar'],
        ['grandpa-gardener', 'GrandpaGardenerAvatar'],
        ['grandma-gardener', 'GrandmaGardenerAvatar'],
        ['flower-gardener', 'FlowerGardenerAvatar'],
        ['orchard-keeper', 'OrchardKeeperAvatar'],
        ['young-farmer-boy', 'YoungFarmerBoyAvatar'],
        ['young-farmer-girl', 'YoungFarmerGirlAvatar'],
        ['teen-gardener', 'TeenGardenerAvatar'],
        ['braided-gardener', 'BraidedGardenerAvatar'],
        ['bald-gardener', 'BaldGardenerAvatar'],
        ['rain-gardener', 'RainGardenerAvatar'],
        ['winter-gardener', 'WinterGardenerAvatar'],
        ['beekeeper', 'BeekeeperAvatar'],
        ['botanist', 'BotanistAvatar'],
        ['garden-chef', 'GardenChefAvatar'],
        ['garden-robot', 'GardenRobotAvatar'],
        ['wooden-robot', 'WoodenRobotAvatar'],
        ['butterfly', 'ButterflyAvatar'],
        ['bumblebee', 'BumblebeeAvatar'],
        ['ladybug', 'LadybugAvatar'],
        ['garden-frog', 'GardenFrogAvatar'],
        ['hedgehog', 'HedgehogAvatar'],
        ['rabbit', 'RabbitAvatar'],
        ['garden-cat', 'GardenCatAvatar'],
        ['fox-gardener', 'FoxGardenerAvatar'],
        ['mushroom-sprite', 'MushroomSpriteAvatar'],
        ['garden-gnome', 'GardenGnomeAvatar'],
    ]);

const gardenAvatarIdsByAsset: ReadonlyMap<GameAssetName, string> = new Map(
    Array.from(gardenAvatarAssetsById, ([id, assetName]) => [assetName, id]),
);

/** The profile avatar id an avatar model belongs to. */
export function getGardenAvatarId(assetName: GameAssetName) {
    return gardenAvatarIdsByAsset.get(assetName);
}

/**
 * The model for a profile avatar id another visitor wears. An id this
 * build does not know (a newer avatar, or anything else) gets the default.
 */
export function resolveGardenAvatarAssetById(id: string | undefined) {
    return (
        (id === undefined ? undefined : gardenAvatarAssetsById.get(id)) ??
        defaultGardenAvatarAsset
    );
}

export function resolveGardenAvatarAsset(
    avatarUrl: string | null | undefined,
): GameAssetName {
    const id = avatarUrl ? getBuiltInAvatarId(avatarUrl) : undefined;
    return id
        ? (gardenAvatarAssetsById.get(id) ?? defaultGardenAvatarAsset)
        : defaultGardenAvatarAsset;
}
