import { adviceLabel } from '@gredice/js/advice';
import { GamePlantDiseaseIcon, GamePlantPestIcon } from '@gredice/ui/GameIcons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CommunityEntitySuggestionButton } from '../../components/community-edits/CommunityEntitySuggestionButton';
import { PlantHealthIssueDirectory } from '../../components/plant-health/PlantHealthIssueDirectory';
import {
    plantHealthIssueShortDescription,
    plantHealthIssueTitle,
} from '../../components/plant-health/plantHealthIssueContent';
import { DirectoryHeader } from '../../components/shared/DirectoryHeader';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { PageFilterInput } from '../../components/shared/PageFilterInput';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../components/shared/seo/StructuredDataScript';
import { getPlantPestsData } from '../../lib/plants/getPlantHealthIssuesData';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';

const pageDescription =
    'Pregled štetnika koji mogu napasti biljke u gredicama, s pogođenim biljkama i preporučenim radnjama.';
const pageCategory = 'Zdravlje biljaka';

export const revalidate = 86400;
export const metadata: Metadata = createPublicMetadata({
    title: 'Štetnici biljaka',
    description: pageDescription,
    path: KnownPages.PlantPests,
    category: pageCategory,
});

export default async function PlantPestsPage({
    searchParams,
}: PageProps<'/stetnici'>) {
    const params = await searchParams;
    const search = Array.isArray(params.pretraga)
        ? (params.pretraga[0] ?? '')
        : (params.pretraga ?? '');
    const [issues, plants] = await Promise.all([
        getPlantPestsData(),
        getPlantsData(),
    ]);
    const suggestionPlants = plants
        .map((plant) => ({
            value: String(plant.id),
            label: plant.information.name,
        }))
        .sort((left, right) => left.label.localeCompare(right.label, 'hr'));
    const orderedIssues = issues.toSorted((left, right) =>
        plantHealthIssueTitle(left).localeCompare(
            plantHealthIssueTitle(right),
            'hr',
        ),
    );

    return (
        <Stack spacing={8}>
            <StructuredDataScript
                data={{
                    '@context': 'https://schema.org',
                    '@type': 'ItemList',
                    name: 'Štetnici biljaka',
                    itemListElement: orderedIssues.map((issue, index) => {
                        const title = plantHealthIssueTitle(issue);
                        return {
                            '@type': 'ListItem',
                            position: index + 1,
                            item: {
                                '@type': 'Article',
                                name: title,
                                description:
                                    plantHealthIssueShortDescription(issue),
                                url: `https://www.gredice.com${KnownPages.PlantPest(issue.slug || title)}`,
                            },
                        };
                    }),
                }}
            />
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: adviceLabel, href: KnownPages.Advice },
                    { label: 'Štetnici' },
                ]}
            />
            <DirectoryHeader
                tagline={pageCategory}
                header="Štetnici biljaka"
                visual={<GamePlantPestIcon aria-hidden className="size-full" />}
                subHeader="Pronađi štetnika prema nazivu, simptomima ili biljci i provjeri preporučene radnje."
            >
                <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-end">
                    <Suspense>
                        <PageFilterInput
                            searchParamName="pretraga"
                            fieldName="plant-pest-search"
                            initialValue={search}
                            navigateOnChange
                            placeholder="Naziv, simptom ili biljka"
                            className="w-full [&>div]:bg-card"
                        />
                    </Suspense>
                    <NavigatingButton
                        href={KnownPages.PlantDiseases}
                        variant="outlined"
                        startDecorator={<GamePlantDiseaseIcon aria-hidden />}
                    >
                        Bolesti biljaka
                    </NavigatingButton>
                </div>
            </DirectoryHeader>
            <PlantHealthIssueDirectory
                issues={orderedIssues}
                kind="pest"
                search={search}
                suggestion={
                    <CommunityEntitySuggestionButton
                        kind="pest"
                        plants={suggestionPlants}
                        publicPath={KnownPages.PlantPests}
                    />
                }
            />
            <Row spacing={4}>
                <Typography level="body1">
                    Jesu li ti informacije o štetnicima korisne?
                </Typography>
                <FeedbackModal topic="www/plant-pests" />
            </Row>
        </Stack>
    );
}
