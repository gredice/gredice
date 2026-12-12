import { Button } from '@gredice/ui/Button';
import { Book, Eye, Sprout } from '@gredice/ui/icons';
import { DebugScenePage } from '../DebugScenePage';
import { PlantCatalogPerformanceViewerDynamic } from './PlantCatalogPerformanceViewerDynamic';
import { PlantPerformanceViewerDynamic } from './PlantPerformanceViewerDynamic';

export const instant = false;

type DebugPlantsSearchParams = Promise<{
    catalog?: string | string[];
    labels?: string | string[];
}>;

function isCatalogRequested(value: string | string[] | undefined) {
    return Array.isArray(value) ? value.includes('1') : value === '1';
}

export default async function DebugPlantsPage({
    searchParams,
}: {
    searchParams: DebugPlantsSearchParams;
}) {
    const query = await searchParams;
    const catalogRequested = isCatalogRequested(query.catalog);
    const labelsRequested = isCatalogRequested(query.labels);

    const labelAction = labelsRequested ? 'Sakrij oznake' : 'Prikaži oznake';
    const viewAction = catalogRequested
        ? 'Gusto zasađen vrt'
        : 'Katalog biljaka';

    return (
        <DebugScenePage
            title={catalogRequested ? 'Katalog biljaka' : 'Gusto zasađen vrt'}
            actions={
                <>
                    {catalogRequested && (
                        <Button
                            className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
                            variant="soft"
                            color={labelsRequested ? 'brand' : 'neutral'}
                            title={labelAction}
                            startDecorator={
                                <Eye aria-hidden className="size-4" />
                            }
                            href={
                                labelsRequested
                                    ? '/debug/plants?catalog=1'
                                    : '/debug/plants?catalog=1&labels=1'
                            }
                        >
                            <span className="max-sm:sr-only">
                                {labelAction}
                            </span>
                        </Button>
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
                    showLabels={labelsRequested}
                />
            ) : (
                <PlantPerformanceViewerDynamic />
            )}
        </DebugScenePage>
    );
}
