import type { BlockData } from '@gredice/client';
import {
    autumnAsterPotNames,
    getAutumnAsterPot,
} from '@gredice/js/autumnAsterPots';
import { autumnBlanketBench } from '@gredice/js/autumnBlanketBench';
import {
    autumnEntranceNames,
    getAutumnEntrance,
} from '@gredice/js/autumnEntrances';
import { autumnGrassNames, getAutumnGrass } from '@gredice/js/autumnGrasses';
import {
    autumnLeafPileNames,
    getAutumnLeafPile,
} from '@gredice/js/autumnLeafPiles';
import { autumnShrub } from '@gredice/js/autumnShrub';
import { birdFeeder } from '@gredice/js/birdFeeder';
import { chestnutRoastingCart } from '@gredice/js/chestnutRoastingCart';
import { fallenLog } from '@gredice/js/fallenLog';
import {
    fireworkBoxNames,
    getFireworkBoxItem,
} from '@gredice/js/fireworkBoxes';
import { gardenBrazier } from '@gredice/js/gardenBrazier';
import { gardenScarecrow } from '@gredice/js/gardenScarecrow';
import { gardenTeaTable } from '@gredice/js/gardenTeaTable';
import {
    getHalloweenAccent,
    halloweenAccentNames,
} from '@gredice/js/halloweenAccents';
import { getHarvestCrate, harvestCrateNames } from '@gredice/js/harvestCrates';
import {
    getHarvestPumpkin,
    harvestPumpkinNames,
} from '@gredice/js/harvestPumpkins';
import { harvestWheelbarrow } from '@gredice/js/harvestWheelbarrow';
import {
    getHedgehogShelter,
    hedgehogShelterNames,
} from '@gredice/js/hedgehogShelter';
import { leafRake } from '@gredice/js/leafRake';
import {
    getPumpkinLantern,
    pumpkinLanternNames,
} from '@gredice/js/pumpkinLanterns';
import { seasonalMaple } from '@gredice/js/seasonalMaple';
import { seedDryingRack } from '@gredice/js/seedDryingRack';
import { stackedFirewood } from '@gredice/js/stackedFirewood';
import {
    getWinterItem,
    winterCollectionNames,
} from '@gredice/js/winterCollection';
import {
    getWoodlandArrangement,
    woodlandArrangementNames,
} from '@gredice/js/woodlandArrangements';
import { woodlandMushrooms } from '@gredice/js/woodlandMushrooms';
import { cx } from '@gredice/ui/utils';
import * as ReactQuery from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { type PropsWithChildren, useEffect, useMemo, useRef } from 'react';
import type {
    GameCameraRigApi,
    GameCameraSnapshot,
} from '../../../packages/game/src/controls/GameCameraRigApi';
import { arrowSignNames } from '../../../packages/game/src/entities/signageConfig';
import {
    gameHudBottomBarClassName,
    gameHudBottomControlsClassName,
    gameHudBottomItemsClassName,
    getGameHudBottomCloseupClassName,
} from '../../../packages/game/src/GameHud';
import { withGardenOptimisticMutationLock } from '../../../packages/game/src/hooks/gardenOptimisticMutationLock';
import { currentAccountKeys } from '../../../packages/game/src/hooks/useCurrentAccount';
import {
    currentGardenKeys,
    useCurrentGarden,
} from '../../../packages/game/src/hooks/useCurrentGarden';
import { gardenAccountGroupsKeys } from '../../../packages/game/src/hooks/useGardenAccountGroups';
import { ControlsTooltipHud } from '../../../packages/game/src/hud/ControlsTooltipHud';
import { ItemsHud } from '../../../packages/game/src/hud/ItemsHud';
import {
    usePendingHudPlacement,
    usePendingHudPlacementStore,
} from '../../../packages/game/src/hud/pendingHudPlacement';
import { defaultLocalSandboxStorageKey } from '../../../packages/game/src/localSandboxGarden';
import { packLayoutGardenSignature } from '../../../packages/game/src/packLayouts/packLayoutPreviewState';
import { registerGameSceneRuntimeActivity } from '../../../packages/game/src/scene/sceneRuntimeActivity';
import {
    createGameState,
    GameStateContext,
    useGameState,
    useGameStateStore,
} from '../../../packages/game/src/useGameState';
import { useCurrentGardenIdParam } from '../../../packages/game/src/useUrlState';
import { createPackLayoutFixturePack } from '../../../packages/game/tests/ownedPackLayoutFixture';

const now = '2026-05-13T00:00:00.000Z';

const blockFixtures: Record<
    string,
    {
        label: string;
        shortDescription: string;
        sunflowers: number;
        height: number;
        stackable: boolean;
        spanDepth?: number;
        spanWidth?: number;
    }
> = {
    LemonadeStand: {
        label: 'LemonadeStand',
        shortDescription: 'Mock block for HUD layout tests.',
        sunflowers: 10,
        height: 1,
        stackable: false,
        spanDepth: 2,
        spanWidth: 3,
    },
    Raised_Bed: {
        label: 'Raised Bed',
        shortDescription: 'One complete raised bed with a 1 by 2 footprint.',
        sunflowers: 20,
        height: 0.4,
        stackable: false,
        spanDepth: 2,
        spanWidth: 1,
    },
    Block_Stone: {
        label: 'Kamen',
        shortDescription:
            'Veliki kameni blok sa zakošenim bridovima za čvrste vrtne površine i zidove.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Stone_Angle: {
        label: 'Kamen rub',
        shortDescription:
            'Kosi kameni rub sa zakošenim bridovima za završetke kamenih površina.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Gravel: {
        label: 'Šljunak',
        shortDescription:
            'Topliji sivosmeđi šljunčani blok sa sitnim kamenčićima za povezane staze i suhe vrtne površine.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Gravel_Angle: {
        label: 'Šljunak rub',
        shortDescription:
            'Kosi rub od toplijeg sivosmeđeg šljunka za prirodne prijelaze uz staze i nasipe.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Dry_Ground: {
        label: 'Suha zemlja',
        shortDescription:
            'Topla smeđa suha zemlja, tek nešto svjetlija od obične zemlje, za osunčane i ogoljene dijelove vrta.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Dry_Ground_Angle: {
        label: 'Suha zemlja rub',
        shortDescription:
            'Kosi rub tople smeđe suhe zemlje za blage prijelaze između terenskih razina.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Dry_Ground_Corner: {
        label: 'Suha zemlja kut',
        shortDescription:
            'Kutni nagib tople smeđe suhe zemlje za vanjske zavoje terena.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Dry_Ground_Reverse_Corner: {
        label: 'Suha zemlja obrnuti kut',
        shortDescription:
            'Obrnuti kutni nagib tople smeđe suhe zemlje za unutarnje zavoje terena.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Swamp_Ground: {
        label: 'Močvarna zemlja',
        shortDescription:
            'Smeđezelena vlažna zemlja sa svijetlosmeđim raslinjem za močvarne dijelove vrta.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Swamp_Ground_Angle: {
        label: 'Močvarna zemlja rub',
        shortDescription:
            'Kosi rub smeđezelene močvarne zemlje sa svijetlosmeđim raslinjem.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Swamp_Water: {
        label: 'Močvarna voda',
        shortDescription:
            'Zelenkasta močvarna voda sa zelenim algama na mirnoj površini.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Stone_Stairs: {
        label: 'Kamene stube',
        shortDescription:
            'Pune kamene stube s dvije razine za povezivanje nižih i viših površina.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Stone_Stairs_Corner: {
        label: 'Kutne kamene stube',
        shortDescription:
            'Kutne kamene stube s dvije razine za povezivanje kamenih stubišta oko zavoja.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Polished_Stone: {
        label: 'Polirani kamen',
        shortDescription:
            'Jednodijelni blok glatkog poliranog kamena za uredne vrtne površine i zidove.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Polished_Stone_Angle: {
        label: 'Polirani kamen rub',
        shortDescription:
            'Kosi jednodijelni rub od poliranog kamena za uredne prijelaze između razina.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Polished_Stone_Stairs: {
        label: 'Polirane kamene stube',
        shortDescription:
            'Jednodijelne polirane kamene stube s dvije razine za ravne prijelaze.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    Block_Polished_Stone_Stairs_Corner: {
        label: 'Kutne polirane kamene stube',
        shortDescription:
            'Jednodijelne kutne stube od poliranog kamena za povezivanje stubišta oko zavoja.',
        sunflowers: 5,
        height: 0.4,
        stackable: true,
    },
    MulchWood: {
        label: 'Malč - kora drveta',
        shortDescription:
            'Malč od kore drveta koristi se za zadržavanje vlage, zaštitu tla i smanjenje rasta korova.',
        sunflowers: 20,
        height: 0.01,
        stackable: true,
    },
    MulchCoconut: {
        label: 'Malč - kokosova kora',
        shortDescription:
            'Malč od kokosove kore koristi se za zaštitu tla, očuvanje vlage i dekorativni izgled gredice.',
        sunflowers: 20,
        height: 0.01,
        stackable: true,
    },
    MulchHey: {
        label: 'Malč - slama',
        shortDescription:
            'Malč od slame koristi se za zaštitu tla, zadržavanje vlage i sprječavanje rasta korova.',
        sunflowers: 20,
        height: 0.01,
        stackable: true,
    },
    SmallWoodenBridge: {
        label: 'Mali drveni most',
        shortDescription:
            'Mali lučni most za povezivanje obala uskog vrtnog kanala.',
        sunflowers: 80,
        height: 0.38,
        stackable: false,
    },
    OutletDisplayTable: {
        label: 'Drveni izložbeni stol',
        shortDescription:
            'Čvrst drveni stol za izlaganje tegli, biljaka i vrtnih ukrasa.',
        sunflowers: 40,
        height: 0.67,
        stackable: true,
    },
    WoodenWalkway: {
        label: 'Drvena staza',
        shortDescription:
            'Ravne drvene daske za stazu preko tla ili uskog vodenog kanala.',
        sunflowers: 40,
        height: 0.1,
        stackable: false,
    },
    Fence: {
        label: 'Ograda',
        shortDescription:
            'Drvena ograda koja se povezuje sa susjednim dijelovima.',
        sunflowers: 5,
        height: 0.58,
        stackable: false,
    },
    WhiteFence: {
        label: 'Bijela ograda',
        shortDescription:
            'Tanka bijela ograda sa širokim šiljastim daskama koja se povezuje sa susjednim dijelovima.',
        sunflowers: 5,
        height: 0.72,
        stackable: false,
    },
    StoneFence: {
        label: 'Kamena ograda',
        shortDescription:
            'Ograda od nepravilnog kamena koja se povezuje sa susjednim kamenim dijelovima.',
        sunflowers: 5,
        height: 0.68,
        stackable: false,
    },
    PolishedStoneFence: {
        label: 'Ograda od poliranog kamena',
        shortDescription:
            'Jednostavna glatka ograda koja se povezuje sa susjednim dijelovima od poliranog kamena.',
        sunflowers: 5,
        height: 0.68,
        stackable: false,
    },
    FenceGate: {
        label: 'Vrata za drvenu ogradu',
        shortDescription:
            'Drvena vrtna vrata koja se otvaraju dodirom i propuštaju posjetitelje i životinje.',
        sunflowers: 8,
        height: 0.72,
        stackable: false,
    },
    WhiteFenceGate: {
        label: 'Vrata za bijelu ogradu',
        shortDescription:
            'Bijela vrtna vrata koja se otvaraju dodirom i uklapaju u bijelu ogradu.',
        sunflowers: 8,
        height: 0.72,
        stackable: false,
    },
    StoneFenceGate: {
        label: 'Vrata za kamenu ogradu',
        shortDescription:
            'Metalna vrtna vrata između stupova od nepravilnog kamena.',
        sunflowers: 8,
        height: 0.68,
        stackable: false,
    },
    PolishedStoneFenceGate: {
        label: 'Vrata za ogradu od poliranog kamena',
        shortDescription:
            'Metalna vrtna vrata između glatkih stupova od poliranog kamena.',
        sunflowers: 8,
        height: 0.68,
        stackable: false,
    },
    StoneWalkway: {
        label: 'Kamena staza',
        shortDescription:
            'Niske vapnenačke ploče za stazu preko tla ili uskog vodenog kanala.',
        sunflowers: 50,
        height: 0.1,
        stackable: false,
    },
    FishingBoat: {
        label: 'Ribarska barka',
        shortDescription:
            'Tamna drvena barka s dvije klupe, veslima i spremljenom ribarskom mrežom.',
        sunflowers: 150,
        height: 0.62,
        stackable: false,
    },
    FireflyJar: {
        label: 'Staklenka s krijesnicom',
        shortDescription:
            'Vrlo rijetka noćna dekoracija koja svijetli u vrtu i može se kupiti samo noću.',
        sunflowers: 100,
        height: 0.5,
        stackable: true,
    },
    EnamelGardenLamp: {
        label: 'Emajlirana vrtna lampa',
        shortDescription:
            'Visoka vrtna lampa s emajliranim sjenilom i toplim, mirnim svjetlom.',
        sunflowers: 80,
        height: 1.45,
        stackable: false,
    },
    DoubleGardenLightPole: {
        label: 'Dvostruki drveni rasvjetni stup',
        shortDescription:
            'Visoki drveni stup s dvije nasuprotne svjetiljke za osvjetljenje staza i biljaka.',
        sunflowers: 120,
        height: 2.2,
        stackable: false,
    },
    HazelLightArch: {
        label: 'Svjetleći luk od lijeske',
        shortDescription:
            'Luk od lijeskovih grana s visećim lampicama za osvjetljenje vrtnog prolaza.',
        sunflowers: 120,
        height: 1.65,
        stackable: false,
    },
    RoofTileLantern: {
        label: 'Fenjer od starog crijepa',
        shortDescription:
            'Niski fenjer od starog crijepa koji stazu obasjava toplim svjetlom.',
        sunflowers: 40,
        height: 0.4,
        stackable: false,
    },
    WickerGardenLantern: {
        label: 'Pleteni vrtni fenjer',
        shortDescription:
            'Zaobljeni fenjer od pruća koji kroz pletivo širi meko jantarno svjetlo.',
        sunflowers: 60,
        height: 0.7,
        stackable: false,
    },
    WoodenHandLantern: {
        label: 'Drveni ručni fenjer',
        shortDescription:
            'Mali drveni ručni fenjer s toplim svjetlom za vrtne kutke.',
        sunflowers: 50,
        height: 0.66,
        stackable: false,
    },
    MoonRainBarrel: {
        label: 'Mjesečeva bačva',
        shortDescription:
            'Ukrasna drvena bačva s plavom vodom koja noću svijetli poput mjesečine.',
        sunflowers: 100,
        height: 1,
        stackable: false,
    },
    ChickenCoop: {
        label: 'Kokošinjac',
        shortDescription:
            'Topao drveni kokošinjac koji u vrt dovodi znatiželjnu kokoš.',
        sunflowers: 500,
        height: 0.86,
        stackable: false,
    },
    GoatShelter: {
        label: 'Zaklon za kozu',
        shortDescription:
            'Kompaktan drveni zaklon koji u vrt dovodi znatiželjnu kozu.',
        sunflowers: 500,
        height: 1,
        stackable: false,
    },
    HorseStable: {
        label: 'Staja za konja',
        shortDescription:
            'Otvorena drvena staja koja u vrt dovodi konja s bojom dlake po tvojem izboru.',
        sunflowers: 500,
        height: 1.703,
        stackable: false,
        spanDepth: 2,
        spanWidth: 2,
    },
    PigletPen: {
        label: 'Obor za praščića',
        shortDescription:
            'Mali obor s kaljužom koji u vrt dovodi razigranog praščića.',
        sunflowers: 500,
        height: 0.78,
        stackable: false,
    },
    CowShelter: {
        label: 'Zaklon za kravu',
        shortDescription:
            'Prostran otvoreni zaklon koji u vrt dovodi mirnu kravu.',
        sunflowers: 850,
        height: 1.485,
        spanDepth: 2,
        spanWidth: 2,
        stackable: false,
    },
    RabbitHutch: {
        label: 'Kućica za zeca',
        shortDescription:
            'Mala drvena kućica koja u vrt dovodi znatiželjnog zeca.',
        sunflowers: 350,
        height: 0.971,
        stackable: false,
    },
    SheepFold: {
        label: 'Tor za ovcu',
        shortDescription:
            'Ograđeni tor sa zaklonom koji u vrt dovodi pitomu ovcu.',
        sunflowers: 500,
        height: 1.445,
        stackable: false,
        spanDepth: 2,
        spanWidth: 2,
    },
};

function createBlockData(name: string, index: number) {
    const decoration =
        getWinterItem(name) ??
        getFireworkBoxItem(name) ??
        getAutumnEntrance(name) ??
        getHedgehogShelter(name) ??
        getHalloweenAccent(name) ??
        getPumpkinLantern(name) ??
        getWoodlandArrangement(name) ??
        getAutumnGrass(name) ??
        getAutumnLeafPile(name) ??
        (name === gardenBrazier.name
            ? gardenBrazier
            : name === birdFeeder.name
              ? birdFeeder
              : name === seedDryingRack.name
                ? seedDryingRack
                : name === stackedFirewood.name
                  ? stackedFirewood
                  : name === chestnutRoastingCart.name
                    ? chestnutRoastingCart
                    : name === gardenTeaTable.name
                      ? gardenTeaTable
                      : name === autumnBlanketBench.name
                        ? autumnBlanketBench
                        : name === leafRake.name
                          ? leafRake
                          : name === fallenLog.name
                            ? fallenLog
                            : name === woodlandMushrooms.name
                              ? woodlandMushrooms
                              : name === seasonalMaple.name
                                ? seasonalMaple
                                : name === autumnShrub.name
                                  ? autumnShrub
                                  : name === gardenScarecrow.name
                                    ? gardenScarecrow
                                    : name === harvestWheelbarrow.name
                                      ? harvestWheelbarrow
                                      : (getAutumnAsterPot(name) ??
                                        getHarvestCrate(name) ??
                                        getHarvestPumpkin(name)));
    const fixture = decoration
        ? {
              ...decoration.information,
              ...decoration.attributes,
              sunflowers: decoration.sunflowers,
          }
        : blockFixtures[name];

    return {
        id: index + 1,
        entityType: { id: 8, name: 'block', label: 'Blok' },
        slug: name.toLowerCase().replaceAll('_', '-'),
        information: {
            name,
            label: fixture?.label ?? name.replaceAll('_', ' '),
            shortDescription:
                fixture?.shortDescription ?? 'Mock block for HUD layout tests.',
            fullDescription:
                fixture?.shortDescription ?? 'Mock block for HUD layout tests.',
        },
        attributes: {
            height: fixture?.height ?? 1,
            nightOnlyPurchase: name === 'FireflyJar',
            spanDepth: fixture?.spanDepth,
            spanWidth: fixture?.spanWidth,
            stackable: fixture?.stackable ?? true,
            type: name === 'Raised_Bed' ? 'raisedBed' : 'decoration',
        },
        prices: {
            sunflowers:
                fixture?.sunflowers ?? (name === 'PaintRoller' ? 100 : 10),
        },
        functions: {
            recycler: false,
            raisedBed: name === 'Raised_Bed',
        },
        createdAt: now,
        updatedAt: now,
    } satisfies BlockData;
}

function createMockGameCamera(
    target: [x: number, y: number, z: number],
): GameCameraRigApi {
    const snapshot: GameCameraSnapshot = {
        position: [target[0] - 10, 10, target[2] - 10],
        target,
        version: 1,
        zoom: 100,
    };

    return {
        focus: () => undefined,
        getCamera: () => null,
        getDomElement: () => null,
        getSnapshot: () => snapshot,
        panByDragEdge: () => false,
        projectToScreen: () => null,
        restore: () => undefined,
        subscribe: () => () => undefined,
    };
}

const blockNames = [
    ...winterCollectionNames,
    ...fireworkBoxNames,
    ...harvestPumpkinNames,
    ...autumnAsterPotNames,
    gardenScarecrow.name,
    ...harvestCrateNames,
    harvestWheelbarrow.name,
    autumnShrub.name,
    seasonalMaple.name,
    woodlandMushrooms.name,
    leafRake.name,
    stackedFirewood.name,
    seedDryingRack.name,
    birdFeeder.name,
    ...hedgehogShelterNames,
    gardenBrazier.name,
    gardenTeaTable.name,
    fallenLog.name,
    autumnBlanketBench.name,
    chestnutRoastingCart.name,
    ...autumnLeafPileNames,
    ...autumnGrassNames,
    ...woodlandArrangementNames,
    ...pumpkinLanternNames,
    ...halloweenAccentNames,
    ...autumnEntranceNames,
    'Raised_Bed',
    'Bucket',
    'WateringCan',
    'PaintRoller',
    'Composter',
    'GardenBox',
    'PotLowBowl',
    'PotRoundedBowl',
    'PotBulbousNeck',
    'PotTallTapered',
    'PotHourglass',
    'PotStraightShortTub',
    'PotNarrowFootBowl',
    'PotSquatRidged',
    'PotTallSlenderCone',
    'PotWideLippedCup',
    'Shade',
    'BeachUmbrella',
    'Stool',
    'WoodenBench',
    ...arrowSignNames,
    'WoodenSign',
    'OutletDisplayTable',
    'Fence',
    'WhiteFence',
    'StoneFence',
    'PolishedStoneFence',
    'FenceGate',
    'WhiteFenceGate',
    'StoneFenceGate',
    'PolishedStoneFenceGate',
    'SmallWoodenBridge',
    'WoodenWalkway',
    'StoneWalkway',
    'FishingBoat',
    'StoneSmall',
    'StoneMedium',
    'StoneLarge',
    'MulchWood',
    'MulchCoconut',
    'MulchHey',
    'WaterWell',
    'LemonadeStand',
    'IceCreamCart',
    'SummerHat',
    'BeachTowelStriped',
    'InflatablePoolSmall',
    'BeachChair',
    'PalmTree',
    'BeachBall',
    'SandcastleSmallA',
    'DesertStoneSmall',
    'DesertStoneMedium',
    'DesertStoneLarge',
    'BirdHouse',
    'FireflyJar',
    'EnamelGardenLamp',
    'DoubleGardenLightPole',
    'HazelLightArch',
    'RoofTileLantern',
    'WickerGardenLantern',
    'WoodenHandLantern',
    'MoonRainBarrel',
    'CatPillow',
    'ChickenCoop',
    'DogHouse',
    'GoatShelter',
    'HorseStable',
    'PigletPen',
    'CowShelter',
    'RabbitHutch',
    'SheepFold',
    'Bush',
    'Tree',
    'Pine',
    'PineAdvent',
    'DeadTreeTall',
    'DeadTreeStump',
    'ShovelSmall',
    'Tulip',
    'Sunflower',
    'Rose',
    'CactusBarrel',
    'CactusColumnCluster',
    'CactusPricklyPear',
    'GiftBox_RedWhite',
    'GiftBox_GreenGold',
    'GiftBox_BlueWhite',
    'GiftBox_PurpleSilver',
    'GiftBox_GoldRed',
    'GiftBox_WhiteGreen',
    'Snowman',
    'Block_Grass',
    'Block_Ground',
    'Block_Dry_Ground',
    'Block_Swamp_Ground',
    'Block_Stone',
    'Block_Polished_Stone',
    'Block_Gravel',
    'Block_Sand',
    'Block_Snow',
    'Block_Snow_Falling',
    'Block_Water',
    'Block_Swamp_Water',
    'Block_Grass_Angle',
    'Block_Ground_Angle',
    'Block_Dry_Ground_Angle',
    'Block_Dry_Ground_Corner',
    'Block_Dry_Ground_Reverse_Corner',
    'Block_Swamp_Ground_Angle',
    'Block_Stone_Angle',
    'Block_Polished_Stone_Angle',
    'Block_Gravel_Angle',
    'Block_Sand_Angle',
    'Block_Snow_Angle',
    'Block_Stone_Stairs',
    'Block_Stone_Stairs_Corner',
    'Block_Polished_Stone_Stairs',
    'Block_Polished_Stone_Stairs_Corner',
    'Block_Grass_Corner',
    'Block_Ground_Corner',
    'Block_Sand_Corner',
    'Block_Snow_Corner',
    'Block_Grass_Reverse_Corner',
    'Block_Ground_Reverse_Corner',
    'Block_Sand_Reverse_Corner',
    'Block_Snow_Reverse_Corner',
];

type ItemsHudStoryOptions = {
    appBaseUrl?: string;
    switchable?: boolean;
    includeHarvestPumpkins?: boolean;
    includeGardenScarecrow?: boolean;
    includeHarvestCrates?: boolean;
    includeAutumnAsterPots?: boolean;
    includeHarvestWheelbarrow?: boolean;
    includeAutumnShrub?: boolean;
    includeSeasonalMaple?: boolean;
    includeWoodlandMushrooms?: boolean;
    includeFallenLog?: boolean;
    includeAutumnBlanketBench?: boolean;
    includeLeafRake?: boolean;
    includeStackedFirewood?: boolean;
    includeSeedDryingRack?: boolean;
    includeBirdFeeder?: boolean;
    includeHedgehogShelter?: boolean;
    includeGardenBrazier?: boolean;
    includeGardenTeaTable?: boolean;
    includeChestnutRoastingCart?: boolean;
    includeAutumnLeafPiles?: boolean;
    includeAutumnGrasses?: boolean;
    includeWoodlandArrangements?: boolean;
    includePumpkinLanterns?: boolean;
    includeHalloweenAccents?: boolean;
    includeAutumnEntrances?: boolean;
    /** Publishes the winter collection; a sandbox has it in any case. */
    includeWinterCollection?: boolean;
    /** Publishes the firework boxes; a sandbox has them in any case. */
    includeFireworkBoxes?: boolean;
    freezeTime?: string;
    accountSunflowers?: number;
    cameraTarget?: [x: number, y: number, z: number];
    closeup?: boolean;
    isSandbox?: boolean;
    localSandboxStorageKey?: string;
    pickupBlock?: boolean;
    pickupHudDropTargetActive?: boolean;
    /** Garden cells that already hold a tree. */
    occupiedCells?: Array<{ x: number; z: number }>;
};

function createItemsHudQueryClient({
    accountSunflowers = 50,
    includeHarvestPumpkins = true,
    includeGardenScarecrow = true,
    includeHarvestCrates = true,
    includeAutumnAsterPots = true,
    includeHarvestWheelbarrow = true,
    includeAutumnShrub = true,
    includeSeasonalMaple = true,
    includeWoodlandMushrooms = true,
    includeFallenLog = true,
    includeAutumnBlanketBench = true,
    includeLeafRake = true,
    includeStackedFirewood = true,
    includeSeedDryingRack = true,
    includeBirdFeeder = true,
    includeHedgehogShelter = true,
    includeGardenBrazier = true,
    includeGardenTeaTable = true,
    includeChestnutRoastingCart = true,
    includeAutumnLeafPiles = true,
    includeAutumnGrasses = true,
    includeWoodlandArrangements = true,
    includePumpkinLanterns = true,
    includeHalloweenAccents = true,
    includeAutumnEntrances = true,
    includeWinterCollection = false,
    includeFireworkBoxes = false,
    isSandbox = false,
    switchable = false,
    occupiedCells = [],
}: ItemsHudStoryOptions) {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity },
        },
    });

    queryClient.setQueryData(
        ['blocks'],
        blockNames
            .filter((name) => includeWinterCollection || !getWinterItem(name))
            .filter((name) => includeFireworkBoxes || !getFireworkBoxItem(name))
            .filter(
                (name) => includeHedgehogShelter || !getHedgehogShelter(name),
            )
            .filter(
                (name) => includeHalloweenAccents || !getHalloweenAccent(name),
            )
            .filter(
                (name) => includePumpkinLanterns || !getPumpkinLantern(name),
            )
            .filter((name) => includeBirdFeeder || name !== birdFeeder.name)
            .filter(
                (name) => includeSeasonalMaple || name !== seasonalMaple.name,
            )
            .filter(
                (name) => includeAutumnEntrances || !getAutumnEntrance(name),
            )
            .filter(
                (name) =>
                    includeWoodlandArrangements ||
                    !getWoodlandArrangement(name),
            )
            .filter(
                (name) => includeSeedDryingRack || name !== seedDryingRack.name,
            )
            .filter((name) => includeAutumnGrasses || !getAutumnGrass(name))
            .filter(
                (name) => includeGardenBrazier || name !== gardenBrazier.name,
            )
            .filter(
                (name) =>
                    includeStackedFirewood || name !== stackedFirewood.name,
            )
            .filter(
                (name) =>
                    includeChestnutRoastingCart ||
                    name !== chestnutRoastingCart.name,
            )
            .filter(
                (name) => includeGardenTeaTable || name !== gardenTeaTable.name,
            )
            .filter(
                (name) =>
                    includeAutumnBlanketBench ||
                    name !== autumnBlanketBench.name,
            )
            .filter((name) => includeLeafRake || name !== leafRake.name)
            .filter(
                (name) => includeAutumnLeafPiles || !getAutumnLeafPile(name),
            )
            .filter((name) => includeFallenLog || name !== fallenLog.name)
            .filter(
                (name) =>
                    includeWoodlandMushrooms || name !== woodlandMushrooms.name,
            )
            .filter((name) => includeAutumnShrub || name !== autumnShrub.name)
            .filter(
                (name) => includeAutumnAsterPots || !getAutumnAsterPot(name),
            )
            .filter(
                (name) => includeHarvestPumpkins || !getHarvestPumpkin(name),
            )
            .filter(
                (name) =>
                    includeGardenScarecrow || name !== gardenScarecrow.name,
            )
            .filter((name) => includeHarvestCrates || !getHarvestCrate(name))
            .filter(
                (name) =>
                    includeHarvestWheelbarrow ||
                    name !== harvestWheelbarrow.name,
            )
            .map(createBlockData),
    );
    queryClient.setQueryData(['currentUser'], { id: 'test-user' });
    queryClient.setQueryData(currentAccountKeys, {
        id: 'test-account',
        sunflowers: {
            amount: accountSunflowers,
            history: [],
            nextCursor: null,
        },
    });
    queryClient.setQueryData(['gardens'], [{ id: 1, isSandbox }]);
    const garden = {
        id: 1,
        name: 'Test garden',
        isSandbox,
        backgroundPalette: 'current',
        stacks: occupiedCells.map(({ x, z }) => ({
            position: { x, y: 0, z },
            blocks: [{ id: `occupied:${x}:${z}`, name: 'Tree', rotation: 0 }],
        })),
        location: { lat: 45.739, lon: 16.572 },
        raisedBeds: [],
    };
    queryClient.setQueryData(currentGardenKeys('summer', 1), garden);
    if (switchable) {
        queryClient.setQueryData(currentGardenKeys('summer', 2), {
            ...garden,
            id: 2,
            name: 'Drugi vrt',
            stacks: [],
        });
        queryClient.setQueryData(gardenAccountGroupsKeys, [
            {
                accountId: 'test-account',
                isCurrent: true,
                gardens: [
                    { id: 1, isSandbox },
                    { id: 2, isSandbox },
                ],
            },
        ]);
    }

    return queryClient;
}

function ItemsHudTestProviders({
    appBaseUrl = 'http://localhost',
    includeHarvestPumpkins = true,
    includeGardenScarecrow = true,
    includeHarvestCrates = true,
    includeAutumnAsterPots = true,
    includeHarvestWheelbarrow = true,
    includeAutumnShrub = true,
    includeSeasonalMaple = true,
    includeWoodlandMushrooms = true,
    includeFallenLog = true,
    includeAutumnBlanketBench = true,
    includeLeafRake = true,
    includeStackedFirewood = true,
    includeSeedDryingRack = true,
    includeBirdFeeder = true,
    includeHedgehogShelter = true,
    includeGardenBrazier = true,
    includeGardenTeaTable = true,
    includeChestnutRoastingCart = true,
    includeAutumnLeafPiles = true,
    includeAutumnGrasses = true,
    includeWoodlandArrangements = true,
    includePumpkinLanterns = true,
    includeHalloweenAccents = true,
    includeAutumnEntrances = true,
    includeWinterCollection = false,
    includeFireworkBoxes = false,
    freezeTime = '2026-05-13T12:00:00.000Z',
    children,
    accountSunflowers,
    cameraTarget,
    isSandbox = false,
    switchable = false,
    localSandboxStorageKey,
    closeup = false,
    pickupBlock = false,
    pickupHudDropTargetActive = false,
    occupiedCells,
}: PropsWithChildren<ItemsHudStoryOptions>) {
    const queryClient = useMemo(
        () =>
            createItemsHudQueryClient({
                accountSunflowers,
                isSandbox,
                switchable,
                occupiedCells,
                includeHarvestPumpkins,
                includeGardenScarecrow,
                includeHarvestCrates,
                includeAutumnAsterPots,
                includeHarvestWheelbarrow,
                includeAutumnShrub,
                includeSeasonalMaple,
                includeWoodlandMushrooms,
                includeFallenLog,
                includeAutumnBlanketBench,
                includeLeafRake,
                includeStackedFirewood,
                includeSeedDryingRack,
                includeBirdFeeder,
                includeHedgehogShelter,
                includeGardenBrazier,
                includeGardenTeaTable,
                includeChestnutRoastingCart,
                includeAutumnLeafPiles,
                includeAutumnGrasses,
                includeWoodlandArrangements,
                includePumpkinLanterns,
                includeHalloweenAccents,
                includeAutumnEntrances,
                includeWinterCollection,
                includeFireworkBoxes,
            }),
        [
            accountSunflowers,
            isSandbox,
            switchable,
            includeHarvestPumpkins,
            includeGardenScarecrow,
            includeHarvestCrates,
            includeAutumnAsterPots,
            includeHarvestWheelbarrow,
            includeAutumnShrub,
            includeSeasonalMaple,
            includeWoodlandMushrooms,
            includeFallenLog,
            includeAutumnBlanketBench,
            includeLeafRake,
            includeStackedFirewood,
            includeSeedDryingRack,
            includeBirdFeeder,
            includeHedgehogShelter,
            includeGardenBrazier,
            includeGardenTeaTable,
            includeChestnutRoastingCart,
            includeAutumnLeafPiles,
            includeAutumnGrasses,
            includeWoodlandArrangements,
            includePumpkinLanterns,
            includeHalloweenAccents,
            includeAutumnEntrances,
            includeWinterCollection,
            includeFireworkBoxes,
            occupiedCells,
        ],
    );
    const gameStore = useMemo(() => {
        const store = createGameState({
            appBaseUrl,
            freezeTime: new Date(freezeTime),
            isMock: false,
            localSandboxStorageKey,
            winterMode: 'summer',
        });
        if (pickupBlock) {
            store.setState({
                pickupBlock: {
                    id: 'pickup-block-1',
                    name: 'Block_Grass',
                    rotation: 0,
                },
                itemsHudDropTargetActive: pickupHudDropTargetActive,
            });
        }
        if (closeup) {
            store.setState({ view: 'closeup' });
        }
        if (cameraTarget) {
            store.setState({
                gameCamera: createMockGameCamera(cameraTarget),
            });
        }
        return store;
    }, [
        appBaseUrl,
        cameraTarget,
        closeup,
        freezeTime,
        localSandboxStorageKey,
        pickupBlock,
        pickupHudDropTargetActive,
    ]);

    return (
        <NuqsTestingAdapter>
            <ReactQuery.QueryClientProvider client={queryClient}>
                <GameStateContext.Provider value={gameStore}>
                    {children}
                </GameStateContext.Provider>
            </ReactQuery.QueryClientProvider>
        </NuqsTestingAdapter>
    );
}

function BottomControlsTestFrame({ closeup = false }: { closeup?: boolean }) {
    return (
        <div
            data-testid="bottom-controls"
            aria-hidden={closeup}
            inert={closeup ? true : undefined}
            className={cx(
                gameHudBottomControlsClassName,
                getGameHudBottomCloseupClassName(closeup),
            )}
        >
            <div className="h-10 w-40 rounded-lg border bg-muted" />
        </div>
    );
}

function ItemsHudTestFrame({ closeup = false }: { closeup?: boolean }) {
    return (
        <div
            data-testid="bottom-items"
            aria-hidden={closeup}
            inert={closeup ? true : undefined}
            className={cx(
                gameHudBottomItemsClassName,
                getGameHudBottomCloseupClassName(closeup),
            )}
        >
            <ItemsHud />
        </div>
    );
}

function HudPlacementDragStateProbe({
    finishDrop = false,
}: {
    finishDrop?: boolean;
} = {}) {
    const drag = useGameState((state) => state.hudPlacementDrag);
    const clearDrag = useGameState((state) => state.clearHudPlacementDrag);

    return (
        <>
            <output data-testid="hud-placement-drag-state">
                {drag
                    ? `${drag.blockName}:${drag.dropRequest ? 'drop' : 'drag'}${drag.variant === undefined ? '' : `:${drag.variant.toString()}`}`
                    : 'idle'}
            </output>
            {finishDrop && drag?.dropRequest && (
                <button
                    type="button"
                    data-testid="finish-hud-placement-drop"
                    onClick={clearDrag}
                >
                    Dovrši spuštanje
                </button>
            )}
        </>
    );
}

function PendingPlacementStateProbe() {
    const placement = usePendingHudPlacement((state) => state.placement);

    return (
        <output data-testid="pending-placement-state">
            {placement
                ? `${placement.blockName}@${placement.cell.x.toString()},${placement.cell.z.toString()}:r${placement.rotation.toString()}`
                : 'idle'}
        </output>
    );
}

/**
 * Stands in for the 3D scene's preview of a tapped item
 * (`PendingHudPlacementPreview`), which the tray needs to offer tap
 * placement. Stories without it behave like the 2D overview.
 */
function PendingPlacementPreviewSurfaceStandIn() {
    const pendingStore = usePendingHudPlacementStore();
    useEffect(
        () => pendingStore.getState().registerPreviewSurface(),
        [pendingStore],
    );
    return null;
}

/** Stands in for a tap on a garden cell, which needs the 3D scene. */
function PendingPlacementMoveControl({
    cell,
}: {
    cell: { x: number; z: number };
}) {
    const moveTo = usePendingHudPlacement((state) => state.moveTo);

    return (
        <button
            type="button"
            data-testid="pending-placement-move"
            className="absolute top-12 left-2 size-11"
            onClick={() => moveTo(cell)}
        >
            {`${cell.x.toString()},${cell.z.toString()}`}
        </button>
    );
}

function PendingPlacementRaceControls() {
    const [, selectGarden] = useCurrentGardenIdParam();
    const { data: garden } = useCurrentGarden();
    const store = useGameStateStore();
    const held = useRef<(() => void) | null>(null);
    useEffect(() => () => held.current?.(), []);

    function holdOptimisticUpdate() {
        const gate = Promise.withResolvers<void>();
        held.current = gate.resolve;
        void withGardenOptimisticMutationLock(
            JSON.stringify(currentGardenKeys('summer', 1)),
            () => gate.promise,
        );
    }

    return (
        <div className="absolute top-0 right-0 grid">
            <output data-testid="selected-garden">{garden?.id}</output>
            <button type="button" onClick={() => selectGarden(2)}>
                Drugi vrt
            </button>
            <button type="button" onClick={holdOptimisticUpdate}>
                Zadrži optimističko ažuriranje
            </button>
            <button type="button" onClick={() => held.current?.()}>
                Pusti optimističko ažuriranje
            </button>
            <button
                type="button"
                onClick={() => {
                    const state = store.getState();
                    state.setPickupBlock(
                        state.pickupBlock
                            ? null
                            : {
                                  id: 'carried',
                                  name: 'Block_Grass',
                                  rotation: 0,
                              },
                    );
                }}
            >
                Promijeni nošenje bloka
            </button>
            <button
                type="button"
                onClick={() => {
                    const state = store.getState();
                    state.setPackLayoutPreview(
                        state.packLayoutPreview || !garden
                            ? null
                            : {
                                  key: 'preview-fixture',
                                  userId: 'test-user',
                                  accountId: 'test-account',
                                  gardenId: garden.id,
                                  pack: createPackLayoutFixturePack(),
                                  layoutId: 'layout-fixture',
                                  anchor: { x: 0, y: 0 },
                                  rotation: 0,
                                  gardenSignature:
                                      packLayoutGardenSignature(garden),
                              },
                    );
                }}
            >
                Promijeni raspored paketa
            </button>
        </div>
    );
}

/**
 * Where the story cameras look. One array for every render: the providers
 * remake the game store when the target changes, so a fresh array would
 * swap the store on each story update.
 */
const storyCameraTarget: [x: number, y: number, z: number] = [12.4, 0, -7.6];

/**
 * The tray with tap-then-confirm placement: the camera looks at (12.4,
 * −7.6), so a tapped item starts on (12, −8) when that cell is free.
 */
export function ItemsHudTapPlacementStory({
    accountSunflowers = 50,
    moveTarget,
    occupiedCells,
    raceControls = false,
    showHud = true,
}: {
    accountSunflowers?: number;
    moveTarget?: { x: number; z: number };
    occupiedCells?: Array<{ x: number; z: number }>;
    raceControls?: boolean;
    showHud?: boolean;
}) {
    return (
        <ItemsHudTestProviders
            accountSunflowers={accountSunflowers}
            cameraTarget={storyCameraTarget}
            occupiedCells={occupiedCells}
            switchable={raceControls}
        >
            <div className="relative h-screen w-screen overflow-hidden">
                <PendingPlacementPreviewSurfaceStandIn />
                <PendingPlacementStateProbe />
                <HudPlacementDragStateProbe />
                {raceControls ? <PendingPlacementRaceControls /> : null}
                {moveTarget ? (
                    <PendingPlacementMoveControl cell={moveTarget} />
                ) : null}
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    {showHud ? <ItemsHudTestFrame /> : null}
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function ItemsHudAlignmentStory({
    includeHarvestPumpkins = true,
    includeGardenScarecrow = true,
    includeHarvestCrates = true,
    includeAutumnAsterPots = true,
    includeHarvestWheelbarrow = true,
    includeAutumnShrub = true,
    includeSeasonalMaple = true,
    includeWoodlandMushrooms = true,
    includeFallenLog = true,
    includeAutumnBlanketBench = true,
    includeLeafRake = true,
    includeStackedFirewood = true,
    includeSeedDryingRack = true,
    includeBirdFeeder = true,
    includeHedgehogShelter = true,
    includeGardenBrazier = true,
    includeGardenTeaTable = true,
    includeChestnutRoastingCart = true,
    includeAutumnLeafPiles = true,
    includeAutumnGrasses = true,
    includeWoodlandArrangements = true,
    includePumpkinLanterns = true,
    includeHalloweenAccents = true,
    includeAutumnEntrances = true,
}: {
    includeHarvestPumpkins?: boolean;
    includeGardenScarecrow?: boolean;
    includeHarvestCrates?: boolean;
    includeAutumnAsterPots?: boolean;
    includeHarvestWheelbarrow?: boolean;
    includeAutumnShrub?: boolean;
    includeSeasonalMaple?: boolean;
    includeWoodlandMushrooms?: boolean;
    includeFallenLog?: boolean;
    includeAutumnBlanketBench?: boolean;
    includeLeafRake?: boolean;
    includeStackedFirewood?: boolean;
    includeSeedDryingRack?: boolean;
    includeBirdFeeder?: boolean;
    includeHedgehogShelter?: boolean;
    includeGardenBrazier?: boolean;
    includeGardenTeaTable?: boolean;
    includeChestnutRoastingCart?: boolean;
    includeAutumnLeafPiles?: boolean;
    includeAutumnGrasses?: boolean;
    includeWoodlandArrangements?: boolean;
    includePumpkinLanterns?: boolean;
    includeHalloweenAccents?: boolean;
    includeAutumnEntrances?: boolean;
}) {
    return (
        <ItemsHudTestProviders
            includeHarvestPumpkins={includeHarvestPumpkins}
            includeGardenScarecrow={includeGardenScarecrow}
            includeHarvestCrates={includeHarvestCrates}
            includeAutumnAsterPots={includeAutumnAsterPots}
            includeHarvestWheelbarrow={includeHarvestWheelbarrow}
            includeAutumnShrub={includeAutumnShrub}
            includeSeasonalMaple={includeSeasonalMaple}
            includeWoodlandMushrooms={includeWoodlandMushrooms}
            includeFallenLog={includeFallenLog}
            includeAutumnBlanketBench={includeAutumnBlanketBench}
            includeLeafRake={includeLeafRake}
            includeStackedFirewood={includeStackedFirewood}
            includeSeedDryingRack={includeSeedDryingRack}
            includeBirdFeeder={includeBirdFeeder}
            includeHedgehogShelter={includeHedgehogShelter}
            includeGardenBrazier={includeGardenBrazier}
            includeGardenTeaTable={includeGardenTeaTable}
            includeChestnutRoastingCart={includeChestnutRoastingCart}
            includeAutumnLeafPiles={includeAutumnLeafPiles}
            includeAutumnGrasses={includeAutumnGrasses}
            includeWoodlandArrangements={includeWoodlandArrangements}
            includePumpkinLanterns={includePumpkinLanterns}
            includeHalloweenAccents={includeHalloweenAccents}
            includeAutumnEntrances={includeAutumnEntrances}
        >
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function ItemsHudDragStateStory({
    accountSunflowers = 50,
    finishDrop = false,
}: {
    accountSunflowers?: number;
    finishDrop?: boolean;
}) {
    return (
        <ItemsHudTestProviders accountSunflowers={accountSunflowers}>
            <div className="relative h-screen w-screen overflow-hidden">
                <PendingPlacementPreviewSurfaceStandIn />
                <HudPlacementDragStateProbe finishDrop={finishDrop} />
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function LowSunflowerBalanceItemsHudDragStateStory() {
    return (
        <ItemsHudTestProviders accountSunflowers={20}>
            <div className="relative h-screen w-screen overflow-hidden">
                <HudPlacementDragStateProbe />
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function ItemsHudCameraTargetStory() {
    return (
        <ItemsHudTestProviders cameraTarget={storyCameraTarget}>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function LowSunflowerBalanceItemsHudStory() {
    return (
        <ItemsHudTestProviders accountSunflowers={20}>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function HorseItemsHudStory() {
    return (
        <ItemsHudTestProviders accountSunflowers={1_000}>
            <div className="relative h-screen w-screen overflow-hidden">
                <HudPlacementDragStateProbe />
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

/**
 * Tests pause the garden scene's runtime (`detail` false), as when the tab is
 * hidden, or resume it (`detail` true).
 */
function SceneRuntimeTestSwitch() {
    useEffect(() => {
        let registration: ReturnType<
            typeof registerGameSceneRuntimeActivity
        > | null = null;
        const setRuntime = (event: Event) => {
            const active =
                event instanceof CustomEvent && event.detail === true;
            registration ??= registerGameSceneRuntimeActivity(active);
            registration.setActive(active);
        };
        window.addEventListener('test-scene-runtime', setRuntime);
        return () => {
            window.removeEventListener('test-scene-runtime', setRuntime);
            registration?.unregister();
        };
    }, []);
    return null;
}

export function ItemsHudControlsTooltipStory() {
    return (
        <ItemsHudTestProviders>
            <SceneRuntimeTestSwitch />
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <div
                        data-testid="bottom-controls"
                        className={cx(
                            gameHudBottomControlsClassName,
                            getGameHudBottomCloseupClassName(false),
                        )}
                    >
                        <div className="h-10 w-40 rounded-lg border bg-muted" />
                        <ControlsTooltipHud />
                    </div>
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

function ControlsTooltipCloseupFrame() {
    const isCloseup = useGameState((state) => state.view === 'closeup');
    const gameStateStore = useGameStateStore();

    return (
        <>
            <button
                type="button"
                onClick={() => gameStateStore.setState({ view: 'closeup' })}
            >
                Uđi u gredicu
            </button>
            <div
                data-testid="bottom-controls"
                aria-hidden={isCloseup}
                inert={isCloseup ? true : undefined}
                className={cx(
                    gameHudBottomControlsClassName,
                    getGameHudBottomCloseupClassName(isCloseup),
                )}
            >
                <ControlsTooltipHud isCloseup={isCloseup} />
            </div>
        </>
    );
}

export function ControlsTooltipCloseupStory() {
    return (
        <ItemsHudTestProviders>
            <div className="relative h-screen w-screen overflow-hidden">
                <ControlsTooltipCloseupFrame />
            </div>
        </ItemsHudTestProviders>
    );
}

export function SandboxItemsHudStory() {
    return (
        <ItemsHudTestProviders isSandbox>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function SandboxItemsHudDropTargetStory() {
    return (
        <ItemsHudTestProviders isSandbox pickupBlock>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function WinterItemsHudStory({
    freezeTime,
    includeFireworkBoxes = false,
}: {
    freezeTime: string;
    includeFireworkBoxes?: boolean;
}) {
    return (
        <ItemsHudTestProviders
            accountSunflowers={100}
            freezeTime={freezeTime}
            includeFireworkBoxes={includeFireworkBoxes}
            includeWinterCollection
        >
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function LocalSandboxItemsHudStory({
    appBaseUrl = '',
}: {
    appBaseUrl?: string;
}) {
    return (
        <ItemsHudTestProviders
            isSandbox
            appBaseUrl={appBaseUrl}
            localSandboxStorageKey={`${defaultLocalSandboxStorageKey}.items-hud-test`}
        >
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function LayoutItemsHudStory({
    onPick,
}: {
    onPick: (value: string) => void;
}) {
    return (
        <ItemsHudTestProviders
            isSandbox
            localSandboxStorageKey={`${defaultLocalSandboxStorageKey}.layout-test`}
        >
            <HudPlacementDragStateProbe finishDrop />
            <div className="absolute inset-x-0 bottom-0 flex justify-center">
                <ItemsHud
                    editor={{
                        beds: [
                            { value: '1', label: 'Gredica 1', empty: false },
                            {
                                value: '2',
                                label: 'Gredica 2 · prazna',
                                empty: true,
                            },
                        ],
                        onSelectBed: onPick,
                    }}
                />
            </div>
        </ItemsHudTestProviders>
    );
}

export function ItemsHudDropTargetStory() {
    return (
        <ItemsHudTestProviders pickupBlock>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function ActiveItemsHudDropTargetStory() {
    return (
        <ItemsHudTestProviders pickupBlock pickupHudDropTargetActive>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame />
                    <ItemsHudTestFrame />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}

export function CloseupBottomHudStory() {
    return (
        <ItemsHudTestProviders closeup>
            <div className="relative h-screen w-screen overflow-hidden">
                <div
                    data-testid="bottom-hud"
                    className={gameHudBottomBarClassName}
                >
                    <BottomControlsTestFrame closeup />
                    <ItemsHudTestFrame closeup />
                </div>
            </div>
        </ItemsHudTestProviders>
    );
}
