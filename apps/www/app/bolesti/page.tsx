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
import { getPlantDiseasesData } from '../../lib/plants/getPlantHealthIssuesData';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';

const pageDescription =
    'Pregled bolesti biljaka koje se mogu pojaviti u gredicama, s pogođenim biljkama i preporučenim radnjama.';
const pageCategory = 'Zdravlje biljaka';

export const revalidate = 86400;
export const metadata: Metadata = createPublicMetadata({
    title: 'Bolesti biljaka',
    description: pageDescription,
    path: KnownPages.PlantDiseases,
    category: pageCategory,
});

export default async function PlantDiseasesPage({
    searchParams,
}: PageProps<'/bolesti'>) {
    const params = await searchParams;
    const search = Array.isArray(params.pretraga)
        ? (params.pretraga[0] ?? '')
        : (params.pretraga ?? '');
    const [issues, plants] = await Promise.all([
        getPlantDiseasesData(),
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
                    name: 'Bolesti biljaka',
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
                                url: `https://www.gredice.com${KnownPages.PlantDisease(issue.slug || title)}`,
                            },
                        };
                    }),
                }}
            />
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: adviceLabel, href: KnownPages.Advice },
                    { label: 'Bolesti biljaka' },
                ]}
            />
            <DirectoryHeader
                tagline={pageCategory}
                header="Bolesti biljaka"
                visual={
                    <GamePlantDiseaseIcon aria-hidden className="size-full" />
                }
                subHeader="Pronađi bolest prema nazivu, simptomima ili biljci i provjeri preporučene radnje."
            >
                <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-end">
                    <Suspense>
                        <PageFilterInput
                            searchParamName="pretraga"
                            fieldName="plant-disease-search"
                            initialValue={search}
                            navigateOnChange
                            placeholder="Naziv, simptom ili biljka"
                            className="w-full [&>div]:bg-card"
                        />
                    </Suspense>
                    <NavigatingButton
                        href={KnownPages.PlantPests}
                        variant="outlined"
                        startDecorator={<GamePlantPestIcon aria-hidden />}
                    >
                        Štetnici biljaka
                    </NavigatingButton>
                </div>
            </DirectoryHeader>
            <PlantHealthIssueDirectory
                issues={orderedIssues}
                kind="disease"
                search={search}
                suggestion={
                    <CommunityEntitySuggestionButton
                        kind="disease"
                        plants={suggestionPlants}
                        publicPath={KnownPages.PlantDiseases}
                    />
                }
            />
            <Row spacing={4}>
                <Typography level="body1">
                    Jesu li ti informacije o bolestima korisne?
                </Typography>
                <FeedbackModal topic="www/plant-diseases" />
            </Row>
        </Stack>
    );
}
