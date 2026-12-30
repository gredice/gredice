'use client';

import type { PlantData, PlantSortData } from '@gredice/client';
import { Button } from '@gredice/ui/Button';
import { Edit, Reset } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useCallback, useState } from 'react';
import { Card, CardOverflow } from '../../../../components/shared/Card';
import { DirectoryHeader } from '../../../../components/shared/DirectoryHeader';
import { KnownPages } from '../../../../src/KnownPages';
import { PlantBlockImage } from '../../PlantBlockImage';
import { resolveProceduralPlantType } from '../../plantNamesWithProceduralModels';
import { PlantGrowthControls } from './PlantGrowthControls';
import { PlantViewerDynamic } from './PlantViewerDynamic';

const MAX_GENERATION = 12;

// The catalogue uses a shorter canvas than the game's default viewer.
// Leave room for the tall trees, as in the 3D plant gallery snapshots.
const tallPlants = new Set(['figtree', 'olivetree', 'youngappletree']);

function getLifecycleWeeks(plant: PlantData): number {
    const attrs = plant.attributes;
    const totalDays =
        (attrs.germinationWindowMax ?? 0) +
        (attrs.growthWindowMax ?? 0) +
        (attrs.harvestWindowMax ?? 0);
    return Math.max(1, Math.ceil(totalDays / 7));
}

function generationToWeeks(generation: number, totalWeeks: number): number {
    return Math.round((generation / MAX_GENERATION) * totalWeeks);
}

export function PlantGrowthViewer({
    plant,
    sorts,
}: {
    plant: PlantData;
    sorts: PlantSortData[];
}) {
    const plantType = resolveProceduralPlantType(plant.information.name);
    const [generation, setGeneration] = useState(MAX_GENERATION * 0.9);
    const [hasInteractedWithViewer, setHasInteractedWithViewer] =
        useState(false);
    const [viewerResetKey, setViewerResetKey] = useState(0);
    const [selectedSortId, setSelectedSortId] = useState<number | null>(
        sorts.length > 0 ? sorts[0].id : null,
    );

    const selectedSort = sorts.find((s) => s.id === selectedSortId) ?? null;
    const totalWeeks = getLifecycleWeeks(plant);
    const currentWeeks = generationToWeeks(generation, totalWeeks);

    const handleSliderChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            setGeneration(Number.parseFloat(e.target.value));
        },
        [],
    );

    const handleViewerReset = useCallback(() => {
        setViewerResetKey((currentKey) => currentKey + 1);
        setHasInteractedWithViewer(false);
    }, []);

    if (!plantType) {
        return (
            <Typography level="body1" secondary>
                3D prikaz nije dostupan za ovu biljku.
            </Typography>
        );
    }

    const seed = selectedSort ? `sort-${selectedSort.id}` : `plant-${plant.id}`;

    return (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8">
            <div className="lg:col-start-2">
                <DirectoryHeader
                    visual={
                        <PlantBlockImage
                            plantName={plant.information.name}
                            alt=""
                            className="size-full object-contain"
                            width={144}
                            height={144}
                        />
                    }
                    tagline="Biljka u 3D vrtu"
                    header={plant.information.name}
                />
            </div>
            <Card className="w-full self-start overflow-hidden rounded-2xl border-tertiary border-b-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
                <CardOverflow className="relative">
                    <section
                        aria-label={`Interaktivni 3D prikaz biljke ${plant.information.name}`}
                        className="relative h-[360px] w-full bg-brand/5 sm:h-[460px]"
                        onPointerDown={() => setHasInteractedWithViewer(true)}
                    >
                        <PlantViewerDynamic
                            key={viewerResetKey}
                            plantType={plantType}
                            zoom={tallPlants.has(plantType) ? 128 : 190}
                            orbitTarget={[
                                0,
                                tallPlants.has(plantType) ? 1.35 : 1.05,
                                0,
                            ]}
                            generation={generation}
                            seed={seed}
                            className="h-full w-full"
                        />
                        <Button
                            aria-label="Vrati 3D prikaz na početni položaj"
                            className="absolute top-3 right-3 size-11 p-0 shadow-sm backdrop-blur-sm"
                            color="neutral"
                            onClick={handleViewerReset}
                            size="lg"
                            title="Vrati prikaz"
                            type="button"
                            variant="soft"
                        >
                            <Reset aria-hidden className="size-4" />
                        </Button>
                        {!hasInteractedWithViewer && (
                            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
                                <Typography
                                    className="rounded-full border bg-background/90 px-3 py-1.5 text-center shadow-sm backdrop-blur-sm"
                                    level="body3"
                                    secondary
                                >
                                    Povuci za okretanje · zumiraj prstima ili
                                    kotačićem
                                </Typography>
                            </div>
                        )}
                    </section>
                </CardOverflow>
            </Card>
            <Stack spacing={6}>
                <PlantGrowthControls
                    currentWeeks={currentWeeks}
                    totalWeeks={totalWeeks}
                    generation={generation}
                    maxGeneration={MAX_GENERATION}
                    onSliderChange={handleSliderChange}
                />
                {sorts.length > 0 && (
                    <Stack spacing={2}>
                        <Typography
                            component="h2"
                            id="plant-sort-options"
                            level="h5"
                        >
                            Sorta
                        </Typography>
                        <fieldset
                            aria-labelledby="plant-sort-options"
                            className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0"
                        >
                            {sorts.map((sort) => (
                                <Button
                                    aria-pressed={selectedSortId === sort.id}
                                    key={sort.id}
                                    onClick={() => setSelectedSortId(sort.id)}
                                    size="sm"
                                    type="button"
                                    variant={
                                        selectedSortId === sort.id
                                            ? 'soft'
                                            : 'outlined'
                                    }
                                    color={
                                        selectedSortId === sort.id
                                            ? 'success'
                                            : 'neutral'
                                    }
                                    className={cx(
                                        selectedSortId === sort.id
                                            ? 'ring-1 ring-green-600/30'
                                            : 'hover:border-green-400 hover:bg-green-50/60 dark:hover:bg-green-950/30',
                                    )}
                                >
                                    {sort.information.name}
                                </Button>
                            ))}
                        </fieldset>
                    </Stack>
                )}
                <Typography
                    level="body1"
                    secondary
                    className="max-w-prose text-pretty"
                >
                    {plant.information.description}
                </Typography>
                <div className="flex flex-wrap gap-3">
                    <Button
                        href={KnownPages.Plant(
                            plant.slug || plant.information.name,
                        )}
                        color="brand"
                    >
                        Pogledaj u katalogu
                    </Button>
                    <Button
                        variant="outlined"
                        startDecorator={<Edit />}
                        href={`${KnownPages.BlockPlantGenerator}?plant=${plantType}`}
                    >
                        Uredi biljku
                    </Button>
                </div>
            </Stack>
        </div>
    );
}
