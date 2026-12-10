import { decodeRouteParam } from '@gredice/js/uri';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlantHealthIssueDetail } from '../../../components/plant-health/PlantHealthIssueDetail';
import {
    plantHealthIssueShortDescription,
    plantHealthIssueTitle,
} from '../../../components/plant-health/plantHealthIssueContent';
import { StructuredDataScript } from '../../../components/shared/seo/StructuredDataScript';
import { getEntityContributors } from '../../../lib/community/getEntityContributors';
import { getPlantPestsData } from '../../../lib/plants/getPlantHealthIssuesData';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { matchesPageAlias, toPageAlias } from '../../../src/pageAliases';

export const revalidate = 86400;

export async function generateMetadata(
    props: PageProps<'/stetnici/[alias]'>,
): Promise<Metadata> {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const issue = (await getPlantPestsData()).find((candidate) =>
        matchesPageAlias(plantHealthIssueTitle(candidate), alias),
    );

    if (!issue) {
        notFound();
    }

    const title = plantHealthIssueTitle(issue);
    return createPublicMetadata({
        title,
        description:
            plantHealthIssueShortDescription(issue) ||
            `Saznaj više o štetniku biljaka ${title}.`,
        path: KnownPages.PlantPest(issue.slug || title),
        category: 'Štetnik biljaka',
    });
}

export async function generateStaticParams() {
    const issues = await getPlantPestsData();
    return issues.map((issue) => ({
        alias: issue.slug || toPageAlias(plantHealthIssueTitle(issue)),
    }));
}

export default async function PlantPestPage(
    props: PageProps<'/stetnici/[alias]'>,
) {
    const { alias: aliasUnescaped } = await props.params;
    const alias = decodeRouteParam(aliasUnescaped);
    const issue = (await getPlantPestsData()).find((candidate) =>
        matchesPageAlias(plantHealthIssueTitle(candidate), alias),
    );

    if (!issue) {
        notFound();
    }

    const title = plantHealthIssueTitle(issue);
    const path = KnownPages.PlantPest(issue.slug || title);

    return (
        <>
            <StructuredDataScript
                data={{
                    '@context': 'https://schema.org',
                    '@type': 'Article',
                    headline: title,
                    description: plantHealthIssueShortDescription(issue),
                    about: issue.relationships?.affectedPlants?.map(
                        (plant) => plant.name,
                    ),
                    mainEntityOfPage: `https://www.gredice.com${path}`,
                }}
            />
            <PlantHealthIssueDetail
                contributors={await getEntityContributors(issue.id)}
                issue={issue}
                kind="pest"
                path={path}
            />
        </>
    );
}
