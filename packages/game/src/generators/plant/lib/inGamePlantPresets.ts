import { applyPlantStyle } from './chunkyPlantDefinition';
import { applyPlantCondition } from './deadPlantDefinition';
import {
    MAX_PLANT_GENERATION,
    type PlantCondition,
    type PlantDefinition,
    type PlantStyle,
} from './plant-definition-types';
import { plantTypes } from './plant-presets';
import { getNominalMaturePlantHeight } from './plantLodSummary';

interface InGamePlantRuntimeConfig {
    aliases: string[];
    definition: PlantDefinition;
    growthMultiplier: number;
    instanceScale: number;
    matureHeightMeters?: number;
    plantType: keyof typeof plantTypes;
}

export interface ResolvedInGamePlantPreset {
    definition: PlantDefinition;
    growthMultiplier: number;
    instanceScale: number;
    matureHeightMeters?: number;
    plantType: keyof typeof plantTypes;
}

function createRuntimeConfig(
    plantType: keyof typeof plantTypes,
    growthMultiplier: number,
    instanceScale: number,
    aliases: string[] = [],
): InGamePlantRuntimeConfig {
    return {
        aliases,
        definition: plantTypes[plantType],
        growthMultiplier,
        instanceScale,
        plantType,
    };
}

function createHeightCalibratedRuntimeConfig(
    plantType: keyof typeof plantTypes,
    growthMultiplier: number,
    instanceScale: number,
    {
        aliases = [],
        foliageCountMultiplier,
        leafSizeMeters,
        matureHeightMeters,
    }: {
        aliases?: string[];
        foliageCountMultiplier: number;
        leafSizeMeters: number;
        matureHeightMeters: number;
    },
): InGamePlantRuntimeConfig {
    const sourceDefinition = plantTypes[plantType];
    const definition = {
        ...sourceDefinition,
        development: {
            ...sourceDefinition.development,
            foliage: {
                ...sourceDefinition.development.foliage,
                count: Math.round(
                    sourceDefinition.development.foliage.count *
                        foliageCountMultiplier,
                ),
            },
        },
        leaf: {
            ...sourceDefinition.leaf,
            size: leafSizeMeters / instanceScale,
        },
    };
    const targetModelHeight = matureHeightMeters / instanceScale;
    const currentModelHeight = getNominalMaturePlantHeight(definition);
    const verticalHeightContribution =
        definition.development.axes.internodeLengthScale *
        (definition.development.axes.habit === 'prostrate' ? 0.18 : 0.98);

    return {
        aliases,
        definition: {
            ...definition,
            height:
                definition.height +
                (targetModelHeight - currentModelHeight) /
                    verticalHeightContribution,
        },
        growthMultiplier,
        instanceScale,
        matureHeightMeters,
        plantType,
    };
}

const inGamePlantRuntimeConfigs = {
    strawberry: createRuntimeConfig('strawberry', 1.02, 0.28, ['jagoda']),
    blueberry: createRuntimeConfig('blueberry', 0.92, 0.34, ['borovnica']),
    raspberry: createHeightCalibratedRuntimeConfig('raspberry', 0.98, 0.34, {
        aliases: ['malina'],
        foliageCountMultiplier: 1.35,
        leafSizeMeters: 0.16,
        matureHeightMeters: 1.5,
    }),
    tomato: createHeightCalibratedRuntimeConfig('tomato', 1, 0.34, {
        aliases: [
            'rajcica',
            'rajčica',
            'paradajz',
            'cherry tomato',
            'rajcica cherry',
        ],
        foliageCountMultiplier: 1.55,
        leafSizeMeters: 0.2,
        matureHeightMeters: 1.5,
    }),
    bellpepper: createRuntimeConfig('bellpepper', 0.96, 0.32, [
        'paprika',
        'pepper',
        'bell pepper',
        'slatka paprika',
    ]),
    eggplant: createRuntimeConfig('eggplant', 0.94, 0.34, [
        'patlidzan',
        'patlidžan',
        'aubergine',
    ]),
    artichoke: createRuntimeConfig('artichoke', 0.88, 0.36, ['artičoka']),
    okra: createHeightCalibratedRuntimeConfig('okra', 0.92, 0.3, {
        aliases: ['bamija'],
        foliageCountMultiplier: 1.45,
        leafSizeMeters: 0.22,
        matureHeightMeters: 1.5,
    }),
    cucumber: createRuntimeConfig('cucumber', 1.04, 0.34, [
        'krastavac',
        'krastavci',
    ]),
    zucchini: createRuntimeConfig('zucchini', 0.94, 0.38, [
        'tikvica',
        'tikvice',
        'courgette',
    ]),
    pumpkin: createRuntimeConfig('pumpkin', 0.86, 0.4, ['tikva', 'bundeva']),
    melon: createRuntimeConfig('melon', 0.88, 0.38, ['dinja']),
    carrot: createRuntimeConfig('carrot', 0.98, 0.28, ['mrkva']),
    beet: createRuntimeConfig('beet', 0.92, 0.3, ['cikla']),
    radish: createRuntimeConfig('radish', 1.12, 0.24, ['rotkvica', 'rotkvice']),
    turnip: createRuntimeConfig('turnip', 0.94, 0.28, ['repa']),
    onion: createRuntimeConfig('onion', 0.96, 0.28, ['luk']),
    garlic: createRuntimeConfig('garlic', 0.92, 0.24, ['češnjak', 'cesnjak']),
    leek: createRuntimeConfig('leek', 0.98, 0.28, ['poriluk', 'praziluk']),
    chives: createRuntimeConfig('chives', 1.04, 0.22, ['vlasac', 'luk vlasac']),
    swisschard: createRuntimeConfig('swisschard', 0.92, 0.32, [
        'blitva',
        'mangold',
    ]),
    celery: createRuntimeConfig('celery', 0.94, 0.3, ['celer']),
    lettuce: createRuntimeConfig('lettuce', 1.08, 0.28, ['salata']),
    spinach: createRuntimeConfig('spinach', 1.08, 0.26, ['špinat', 'spinat']),
    arugula: createRuntimeConfig('arugula', 1.1, 0.24, ['rukola', 'rocket']),
    mache: createRuntimeConfig('mache', 1.08, 0.22, [
        'matovilac',
        'corn salad',
    ]),
    basil: createRuntimeConfig('basil', 1.02, 0.24, ['bosiljak']),
    dill: createRuntimeConfig('dill', 1.04, 0.24, ['kopar']),
    coriander: createRuntimeConfig('coriander', 1, 0.24, [
        'korijander',
        'cilantro',
    ]),
    lovage: createRuntimeConfig('lovage', 0.92, 0.26, ['ljupčac', 'ljupcac']),
    oregano: createRuntimeConfig('oregano', 0.96, 0.22, ['origano']),
    parsley: createRuntimeConfig('parsley', 1, 0.24, ['peršin', 'persin']),
    thyme: createRuntimeConfig('thyme', 0.92, 0.2, ['timijan']),
    broadbean: createHeightCalibratedRuntimeConfig('broadbean', 0.94, 0.32, {
        aliases: ['bob', 'fava bean'],
        foliageCountMultiplier: 1.35,
        leafSizeMeters: 0.12,
        matureHeightMeters: 1.2,
    }),
    bean: createHeightCalibratedRuntimeConfig('bean', 0.98, 0.32, {
        aliases: ['grah'],
        foliageCountMultiplier: 1.5,
        leafSizeMeters: 0.16,
        matureHeightMeters: 1.5,
    }),
    pea: createHeightCalibratedRuntimeConfig('pea', 1.02, 0.28, {
        aliases: ['grašak', 'grasak'],
        foliageCountMultiplier: 1.4,
        leafSizeMeters: 0.1,
        matureHeightMeters: 1.2,
    }),
    greenbean: createHeightCalibratedRuntimeConfig('greenbean', 1, 0.3, {
        aliases: ['mahuna'],
        foliageCountMultiplier: 1.5,
        leafSizeMeters: 0.16,
        matureHeightMeters: 1.5,
    }),
    broccoli: createRuntimeConfig('broccoli', 0.92, 0.34, ['brokula']),
    cauliflower: createRuntimeConfig('cauliflower', 0.92, 0.34, [
        'cvjetača',
        'cvjetaca',
    ]),
    kale: createRuntimeConfig('kale', 0.94, 0.34, ['kelj']),
    kohlrabi: createRuntimeConfig('kohlrabi', 0.92, 0.3, ['koraba']),
    cabbage: createRuntimeConfig('cabbage', 0.9, 0.36, ['kupus']),
    collard: createRuntimeConfig('collard', 0.9, 0.34, ['raštika', 'rastika']),
    fennel: createRuntimeConfig('fennel', 0.94, 0.3, ['komorač', 'komorac']),
    lemongrass: createRuntimeConfig('lemongrass', 0.92, 0.24, [
        'limunska trava',
    ]),
    wheatgrass: createRuntimeConfig('wheatgrass', 0.98, 0.2, [
        'pšenična trava',
        'psenicna trava',
    ]),
    ornamentalgrass: createRuntimeConfig('ornamentalgrass', 0.84, 0.26, [
        'ukrasna trava',
    ]),
    figtree: createRuntimeConfig('figtree', 0.72, 0.42, ['smokva']),
    olivetree: createRuntimeConfig('olivetree', 0.68, 0.4, ['maslina']),
    youngappletree: createRuntimeConfig('youngappletree', 0.72, 0.42, [
        'mlada jabuka',
        'jabuka',
    ]),
} satisfies Record<string, InGamePlantRuntimeConfig>;

function normalizePlantLabel(value: string) {
    return value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function getRuntimeAliases(config: InGamePlantRuntimeConfig) {
    return [
        config.plantType,
        plantTypes[config.plantType].name,
        ...config.aliases,
    ].map(normalizePlantLabel);
}

export function resolveInGamePlantPreset(
    labels: Array<string | null | undefined>,
): ResolvedInGamePlantPreset | null {
    const normalizedLabels = labels
        .filter((label): label is string => Boolean(label))
        .map(normalizePlantLabel);

    for (const config of Object.values(inGamePlantRuntimeConfigs)) {
        const runtimeAliases = getRuntimeAliases(config);
        const matches = runtimeAliases.some((alias) =>
            normalizedLabels.some(
                (label) =>
                    label === alias ||
                    label.includes(alias) ||
                    alias.includes(label),
            ),
        );

        if (matches) {
            return {
                definition: config.definition,
                growthMultiplier: config.growthMultiplier,
                instanceScale: config.instanceScale,
                matureHeightMeters: config.matureHeightMeters,
                plantType: config.plantType,
            };
        }
    }

    return null;
}

export function getPlantMaturityWindowDays({
    germinationWindowMax,
    growthWindowMax,
}: {
    germinationWindowMax?: number;
    growthWindowMax?: number;
}) {
    return Math.max(1, (germinationWindowMax ?? 0) + (growthWindowMax ?? 0));
}

export function getInGamePlantInstanceScale(
    preset: ResolvedInGamePlantPreset,
    plantsPerRow: number,
) {
    const densityScale = Math.max(
        0.72,
        1 - Math.max(0, plantsPerRow - 2) * 0.12,
    );

    return (
        preset.instanceScale *
        (preset.matureHeightMeters === undefined ? densityScale : 1)
    );
}

const supportedPlantDefinitionCache = new WeakMap<
    PlantDefinition,
    PlantDefinition
>();

/**
 * The definition a raised-bed crop is drawn from: staked or caged crops grow
 * straighter, the chunky style (prototype flag) swaps in fewer, bigger,
 * inflated leaves, and a crop that failed dries out. All variants are
 * cached, so the result is stable.
 */
export function getInGamePlantDefinition(
    preset: ResolvedInGamePlantPreset,
    supported: boolean,
    style: PlantStyle = 'default',
    condition: PlantCondition = 'healthy',
) {
    return applyPlantCondition(
        applyPlantStyle(getSupportedPlantDefinition(preset, supported), style),
        condition,
    );
}

function getSupportedPlantDefinition(
    preset: ResolvedInGamePlantPreset,
    supported: boolean,
) {
    const { definition } = preset;
    const { habit } = definition.development.axes;
    if (
        !supported ||
        (habit !== 'climbing' && habit !== 'upright' && habit !== 'woody')
    ) {
        return definition;
    }

    const cachedDefinition = supportedPlantDefinitionCache.get(definition);
    if (cachedDefinition) {
        return cachedDefinition;
    }

    const supportedDefinition: PlantDefinition = {
        ...definition,
        development: {
            ...definition.development,
            axes: {
                ...definition.development.axes,
                mainStemHorizontalScale: habit === 'climbing' ? 0.07 : 0.04,
            },
        },
    };
    supportedPlantDefinitionCache.set(definition, supportedDefinition);
    return supportedDefinition;
}

export function calculateInGamePlantGeneration({
    currentTime,
    sowDate,
    lifecycleWindowDays,
    growthMultiplier,
    plantStatus,
}: {
    currentTime: Date;
    sowDate: string;
    lifecycleWindowDays: number;
    growthMultiplier: number;
    plantStatus?: string | null;
}) {
    if (plantStatus === 'ready') {
        return MAX_PLANT_GENERATION;
    }

    const elapsedDays = Math.max(
        0,
        (currentTime.getTime() - new Date(sowDate).getTime()) /
            (1000 * 60 * 60 * 24),
    );

    return Math.min(
        MAX_PLANT_GENERATION,
        (elapsedDays / Math.max(lifecycleWindowDays, 1)) *
            MAX_PLANT_GENERATION *
            growthMultiplier,
    );
}
