import { Button } from '@gredice/ui/Button';
import { Book, Eye, Leaf, Sprout } from '@gredice/ui/icons';
import { DebugScenePage } from '../DebugScenePage';
import { PlantCatalogPerformanceViewerDynamic } from './PlantCatalogPerformanceViewerDynamic';
import { PlantPerformanceViewerDynamic } from './PlantPerformanceViewerDynamic';

export const instant = false;

type DebugPlantsSearchParams = Promise<{
    catalog?: string | string[];
    chunkyPlants?: string | string[];
    dead?: string | string[];
    labels?: string | string[];
}>;

function isCatalogRequested(value: string | string[] | undefined) {
    return Array.isArray(value) ? value.includes('1') : value === '1';
}

function getCatalogHref(options: {
    chunkyPlants: boolean;
    dead: boolean;
    labels: boolean;
}) {
    const query = new URLSearchParams({ catalog: '1' });
    for (const [name, enabled] of Object.entries(options)) {
        if (enabled) {
            query.set(name, '1');
        }
    }
    return `/debug/plants?${query.toString()}`;
}

export default async function DebugPlantsPage({
    searchParams,
}: {
    searchParams: DebugPlantsSearchParams;
}) {
    const query = await searchParams;
    const catalogRequested = isCatalogRequested(query.catalog);
    const labelsRequested = isCatalogRequested(query.labels);
    const deadRequested = isCatalogRequested(query.dead);
    const chunkyRequested = isCatalogRequested(query.chunkyPlants);
    const catalogOptions = {
        chunkyPlants: chunkyRequested,
        dead: deadRequested,
        labels: labelsRequested,
    };

    const labelAction = labelsRequested ? 'Sakrij oznake' : 'Prikaži oznake';
    const conditionAction = deadRequested
        ? 'Prikaži zdrave biljke'
        : 'Prikaži uvele biljke';
    const viewAction = catalogRequested
        ? 'Gusto zasađen vrt'
        : 'Katalog biljaka';

    return (
        <DebugScenePage
            title={catalogRequested ? 'Katalog biljaka' : 'Gusto zasađen vrt'}
            actions={
                <>
                    {catalogRequested && (
                        <>
                            <Button
                                className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
                                variant="soft"
                                color={deadRequested ? 'brand' : 'neutral'}
                                title={conditionAction}
                                startDecorator={
                                    <Leaf aria-hidden className="size-4" />
                                }
                                href={getCatalogHref({
                                    ...catalogOptions,
                                    dead: !deadRequested,
                                })}
                            >
                                <span className="max-sm:sr-only">
                                    {conditionAction}
                                </span>
                            </Button>
                            <Button
                                className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
                                variant="soft"
                                color={labelsRequested ? 'brand' : 'neutral'}
                                title={labelAction}
                                startDecorator={
                                    <Eye aria-hidden className="size-4" />
                                }
                                href={getCatalogHref({
                                    ...catalogOptions,
                                    labels: !labelsRequested,
                                })}
                            >
                                <span className="max-sm:sr-only">
                                    {labelAction}
                                </span>
                            </Button>
                        </>
                    )}
                    <Button
                        className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
                        variant="outlined"
                        title={viewAction}
                        startDecorator={
                            catalogRequested ? (
                                <Sprout className="size-4" />
                            ) : (
                                <Book className="size-4" />
                            )
                        }
                        href={
                            catalogRequested
                                ? '/debug/plants'
                                : '/debug/plants?catalog=1'
                        }
                    >
                        <span className="max-sm:sr-only">{viewAction}</span>
                    </Button>
                </>
            }
            data-game-profile-comparison-contract-version={
                process.env.NEXT_PUBLIC_GAME_PROFILE_COMPARISON_CONTRACT_VERSION
            }
            data-game-profile-source-commit={
                process.env.NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT
            }
            data-game-profile-source-dirty={
                process.env.NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY
            }
        >
            {catalogRequested ? (
                <PlantCatalogPerformanceViewerDynamic
                    condition={deadRequested ? 'dead' : 'healthy'}
                    plantStyle={chunkyRequested ? 'chunky' : 'default'}
                    showLabels={labelsRequested}
                />
            ) : (
                <PlantPerformanceViewerDynamic />
            )}
        </DebugScenePage>
    );
}
