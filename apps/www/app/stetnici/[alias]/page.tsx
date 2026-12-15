import { decodeRouteParam } from '@gredice/js/uri';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DirectoryContributors } from '../../../components/community-edits/DirectoryContributors';
import { PlantHealthIssueDetail } from '../../../components/plant-health/PlantHealthIssueDetail';
import {
    plantHealthIssueShortDescription,
    plantHealthIssueTitle,
} from '../../../components/plant-health/plantHealthIssueContent';
import { StructuredDataScript } from '../../../components/shared/seo/StructuredDataScript';
import { getPlantPestsData } from '../../../lib/plants/getPlantHealthIssuesData';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { matchesPageAlias } from '../../../src/pageAliases';

export const revalidate = 86400;

// Generate only visited aliases. Directory edits invalidate the whole route pattern.
export function generateStaticParams() {
    return [];
}

export async function generateMetadata(
    props: PageProps<'/stetnici/[alias]'>,
): Promise<Metadata> {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const issue = (await getPlantPestsData()).find((candidate) =>
        matchesPageAlias(
            plantHealthIssueTitle(candidate),
            alias,
            candidate.slug,
        ),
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

export default async function PlantPestPage(
    props: PageProps<'/stetnici/[alias]'>,
) {
    const { alias: aliasUnescaped } = await props.params;
    const alias = decodeRouteParam(aliasUnescaped);
    const issue = (await getPlantPestsData()).find((candidate) =>
        matchesPageAlias(
            plantHealthIssueTitle(candidate),
            alias,
            candidate.slug,
        ),
    );

    if (!issue) {
        notFound();
    }

    const title = plantHealthIssueTitle(issue);
    const path = KnownPages.PlantPest(issue.slug || title);

    const content = (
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
            <PlantHealthIssueDetail issue={issue} kind="pest" path={path} />
        </>
    );
    return (
        <DirectoryContributors entityTypeName="plantPest" entityId={issue.id}>
            {content}
        </DirectoryContributors>
    );
}
