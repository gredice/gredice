import { adviceLabel } from '@gredice/js/advice';
import { orderBy } from '@gredice/js/arrays';
import { timeZoneDayKey } from '@gredice/js/dates';
import { Card } from '@gredice/ui/Card';
import { PageHeader } from '@gredice/ui/PageHeader';
import { Stack } from '@gredice/ui/Stack';
import { Tabs } from '@gredice/ui/Tabs';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CtaBand } from '../../components/shared/CtaBand';
import { PageFilterInputNoSSR } from '../../components/shared/PageFilterInputNoSSR';
import { SeasonHighlightChip } from '../../components/shared/SeasonHighlightChip';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../components/shared/seo/StructuredDataScript';
import { seasonActivity } from '../../lib/plants/calendarActivities';
import { getPlantSortsData } from '../../lib/plants/getPlantSortsData';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { currentCalendarReview } from '../../lib/plants/plantEvidence';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { publicHtmlGrowthFixture } from '../../tests/publicHtmlGrowthFixture';
import { PlantGuideLinks } from './PlantGuideLinks';
import { PlantsActiveFilters } from './PlantsActiveFilters';
import { PlantsArchiveLinks } from './PlantsArchiveLinks';
import { PlantsCatalogue } from './PlantsCatalogue';
import { PlantsMonthChart } from './PlantsMonthChart';
import { PlantsSeasonPanel } from './PlantsSeasonPanel';
import { PlantsViewTabs } from './PlantsViewTabs';
import { plantArchivePath } from './plantArchivePath';
import { compareCataloguePlantNames, toPlantCatalogue } from './plantCatalogue';
import {
    parsePlantArchiveMonth,
    plantArchiveResultsId,
    plantCalendarMonth,
} from './plantSeason';

const pageCategory = 'Katalog biljaka';

export const metadata: Metadata = createPublicMetadata({
    title: 'Biljke',
    description:
        'Istraži biljke i sorte, usporedi cijene sadnje i pogledaj kalendar sjetve i berbe za kontinentalnu Hrvatsku.',
    path: KnownPages.Plants,
    category: pageCategory,
});

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function PlantsPage({
    searchParams,
}: PageProps<'/biljke'>) {
    const params = await searchParams;
    const view =
        firstParam(params.pregled) === 'kalendar' ? 'kalendar' : 'popis';
    const search = firstParam(params.pretraga);
    const seedTimeFilterValue = firstParam(params.vrijemeZaSijanje);
    const monthValue = firstParam(params.mjesec);
    const filters = {
        currentMonth: plantCalendarMonth(new Date()),
        initialActivity: firstParam(params.aktivnost),
        initialMonth: monthValue,
        initialSearch: search,
        initialSeedTimeFilter: seedTimeFilterValue,
    };
    const [entities, sorts] = await Promise.all([
        getPlantsData(),
        getPlantSortsData(),
    ]);
    const isCanonicalView =
        !search &&
        !seasonActivity(filters.initialActivity).singleActivity &&
        seedTimeFilterValue !== '1' &&
        parsePlantArchiveMonth(monthValue) === null;
    const today = timeZoneDayKey(new Date(), 'Europe/Zagreb');
    const catalogue = toPlantCatalogue(entities, sorts).map((plant) => {
        const calendarReview = currentCalendarReview(plant, today);
        return calendarReview ? { ...plant, calendarReview } : plant;
    });
    const plants =
        process.env.GREDICE_PLAYWRIGHT_CATALOGUE_GROWTH_FIXTURE === 'true'
            ? publicHtmlGrowthFixture(catalogue)
            : catalogue;
    const sortedEntities = orderBy(plants, compareCataloguePlantNames);
    return (
        <Stack>
            {isCanonicalView && (
                <StructuredDataScript
                    data={{
                        '@context': 'https://schema.org',
                        '@type': 'ItemList',
                        name: 'Biljke',
                        itemListElement: sortedEntities.map((plant, index) => ({
                            '@type': 'ListItem',
                            position: index + 1,
                            item: {
                                '@type': 'Thing',
                                '@id': `https://www.gredice.com${KnownPages.Plant(plant.information.name)}`,
                                name: plant.information.name,
                                url: `https://www.gredice.com${KnownPages.Plant(plant.information.name)}`,
                                image: plant.image?.cover?.url,
                            },
                        })),
                    }}
                />
            )}
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: adviceLabel, href: KnownPages.Advice },
                    { label: 'Biljke' },
                ]}
            />
            <div className="pt-4 pb-6">
                <PageHeader
                    highlight={
                        <Suspense fallback={null}>
                            <SeasonHighlightChip
                                href={plantArchivePath({
                                    month: filters.currentMonth,
                                    search: '',
                                    view: 'popis',
                                })}
                            />
                        </Suspense>
                    }
                    tagline={pageCategory}
                    header="Biljke"
                    subHeader="Usporedi vrijeme sjetve, očekivani prinos i cijenu sadnje."
                />
            </div>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
                <PlantsMonthChart
                    view={view}
                    className="lg:flex-[2] lg:min-w-0"
                    filters={filters}
                    plants={plants}
                />
                <PlantsSeasonPanel
                    className="lg:flex-1 lg:min-w-80"
                    filters={filters}
                    plants={plants}
                />
            </div>
            <Tabs
                value={view}
                defaultValue="popis"
                className="mt-6 w-full scroll-mt-24"
                id={plantArchiveResultsId}
            >
                <Card className="flex flex-col gap-2 p-2.5 md:flex-row md:items-center">
                    <Suspense>
                        <PageFilterInputNoSSR
                            searchParamName="pretraga"
                            fieldName="plant-search"
                            initialValue={search}
                            placeholder="Pretraži biljke ili sorte…"
                            className="w-full md:max-w-sm"
                        />
                    </Suspense>
                    <div className="md:ml-auto">
                        <PlantsViewTabs filters={filters} />
                    </div>
                </Card>
                <div className="mt-2 empty:hidden">
                    <PlantsActiveFilters filters={filters} />
                </div>
                <PlantsCatalogue filters={filters} plants={plants} />
            </Tabs>
            <PlantsArchiveLinks />
            {view === 'kalendar' && <PlantGuideLinks />}
            <CtaBand
                id="plants-cta-title"
                title="Od kataloga do gredice u par klikova."
                description="Odaberi biljke i naruči sadnju u aplikaciji."
                secondaryAction={{
                    href: KnownPages.FirstRaisedBedGuide,
                    label: 'Vodič za prvu gredicu',
                }}
                className="mt-8"
            />
        </Stack>
    );
}
