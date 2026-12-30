import { decodeRouteParam } from '@gredice/js/uri';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DirectoryContributors } from '../../../../../components/community-edits/DirectoryContributors';
import { PageContributors } from '../../../../../components/community-edits/PageContributors';
import { RelatedFaq } from '../../../../../components/faq/RelatedFaq';
import { FeedbackModal } from '../../../../../components/shared/feedback/FeedbackModal';
import { PublicBreadcrumbs } from '../../../../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../../../../components/shared/seo/StructuredDataScript';
import { getOperationsData } from '../../../../../lib/plants/getOperationsData';
import { getPlantSortsData } from '../../../../../lib/plants/getPlantSortsData';
import { getPlantsData } from '../../../../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../../../src/KnownPages';
import { merchantReturnPolicy } from '../../../../../src/merchantReturnPolicy';
import { matchesPageAlias } from '../../../../../src/pageAliases';
import { GrowthAttributeCards } from '../../GrowthAttributeCards';
import { getPlantInforationSections } from '../../getPlantInforationSections';
import { HarvestAttributeCards } from '../../HarvestAttributeCards';
import { InformationSection } from '../../InformationSection';
import { PlantFurtherReading } from '../../PlantFurtherReading';
import { PlantHealthSection } from '../../PlantHealthSection';
import { PlantPageHeader } from '../../PlantPageHeader';
import {
    hasPlantRelationships,
    PlantRelationshipsSection,
} from '../../PlantRelationshipsSection';
import { PlantSortSeedsList } from '../../PlantSortSeedsList';
import { PlantStickyBuyBar } from '../../PlantStickyBuyBar';
import { PlantTips } from '../../PlantTips';
import {
    getPlantSowingOffer,
    plantingPriceSpecification,
} from '../../plantSowingOfferData';
import { SowingAttributeCards } from '../../SowingAttributeCards';
import { WateringAttributeCards } from '../../WateringAttributeCards';

export const revalidate = 86400;

// Generate only visited aliases. Directory edits invalidate the whole route pattern.
export function generateStaticParams() {
    return [];
}

export async function generateMetadata(
    props: PageProps<'/biljke/[alias]/sorte/[sortAlias]'>,
): Promise<Metadata> {
    const { alias: aliasUnescaped, sortAlias: sortAliasUnescaped } =
        await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const sortAlias = sortAliasUnescaped
        ? decodeRouteParam(sortAliasUnescaped)
        : null;
    const [plants, sorts] = await Promise.all([
        getPlantsData(),
        getPlantSortsData(),
    ]);
    const plant = plants?.find((plant) =>
        matchesPageAlias(plant.information.name, alias, plant.slug),
    );
    const sort = sorts?.find(
        (sort) =>
            sort.information.plant?.id === plant?.id &&
            matchesPageAlias(sort.information.name, sortAlias, sort.slug),
    );
    if (!plant || !sort) {
        notFound();
    }
    return createPublicMetadata({
        title: sort.information.name,
        description:
            sort.information.shortDescription ??
            sort.information.description ??
            plant.information.description,
        path: KnownPages.PlantSort(
            plant.slug || plant.information.name,
            sort.slug || sort.information.name,
        ),
        category: `Sorta biljke ${plant.information.name}`,
        imageUrl: sort.image?.cover?.url,
        imageAlt: `Fotografija sorte ${sort.information.name}`,
    });
}

export default async function PlantSortPage(
    props: PageProps<'/biljke/[alias]/sorte/[sortAlias]'>,
) {
    const { alias: aliasUnescaped, sortAlias: sortAliasUnescaped } =
        await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const sort = sortAliasUnescaped
        ? decodeRouteParam(sortAliasUnescaped)
        : null;
    if (!alias || !sort) {
        notFound();
    }

    const [plants, sorts, operations] = await Promise.all([
        getPlantsData(),
        getPlantSortsData(),
        getOperationsData(),
    ]);
    const basePlantData = plants?.find((p) =>
        matchesPageAlias(p.information.name, alias, p.slug),
    );
    const sortData = sorts?.find(
        (s) =>
            s.information.plant?.id === basePlantData?.id &&
            matchesPageAlias(s.information.name, sort, s.slug),
    );
    if (!basePlantData || !sortData) {
        notFound();
    }

    const informationSections = getPlantInforationSections(
        basePlantData,
        sortData,
        operations,
    );

    // Map section IDs to their corresponding attribute cards
    const getAttributeCardsForSection = (sectionId: string) => {
        switch (sectionId) {
            case 'sowing':
                return (
                    <SowingAttributeCards
                        attributes={basePlantData.attributes}
                    />
                );
            case 'growth':
                return (
                    <GrowthAttributeCards
                        attributes={basePlantData.attributes}
                    />
                );
            case 'watering':
                return (
                    <WateringAttributeCards
                        attributes={basePlantData.attributes}
                    />
                );
            case 'harvest':
                return (
                    <HarvestAttributeCards
                        attributes={basePlantData.attributes}
                        calendar={basePlantData.calendar}
                        basePlantName={basePlantData.information.name}
                        plantName={sortData.information.name}
                    />
                );
            default:
                return undefined;
        }
    };

    const basePlantPath = KnownPages.Plant(
        basePlantData.slug || basePlantData.information.name,
    );
    const sortPath = KnownPages.PlantSort(
        basePlantData.slug || basePlantData.information.name,
        sortData.slug || sortData.information.name,
    );
    const sortUrl = `https://www.gredice.com${sortPath}`;
    const relationships = hasPlantRelationships(sortData.relationships)
        ? sortData.relationships
        : basePlantData.relationships;
    const health = basePlantData.health;
    const sowingOffer = getPlantSowingOffer(basePlantData, sortData);

    const content = (
        <div className="py-8">
            <StructuredDataScript
                data={
                    sowingOffer.price !== null
                        ? {
                              '@context': 'https://schema.org',
                              '@type': 'Product',
                              name: sortData.information.name,
                              description:
                                  sortData.information.shortDescription ??
                                  sortData.information.description ??
                                  basePlantData.information.description,
                              category: 'Sorta biljke',
                              image:
                                  sortData.image?.cover?.url ??
                                  basePlantData.image?.cover?.url,
                              brand: {
                                  '@type': 'Brand',
                                  name: 'Gredice',
                              },
                              url: sortUrl,
                              offers: {
                                  '@type': 'Offer',
                                  price: sowingOffer.price.toFixed(2),
                                  priceCurrency: 'EUR',
                                  priceSpecification:
                                      plantingPriceSpecification(
                                          sowingOffer.price,
                                      ),
                                  availability: sowingOffer.availableForSowing
                                      ? 'https://schema.org/InStock'
                                      : 'https://schema.org/OutOfStock',
                                  url: sortUrl,
                                  hasMerchantReturnPolicy: merchantReturnPolicy,
                              },
                          }
                        : {
                              '@context': 'https://schema.org',
                              '@type': 'WebPage',
                              name: sortData.information.name,
                              description:
                                  sortData.information.shortDescription ??
                                  sortData.information.description ??
                                  basePlantData.information.description,
                              image:
                                  sortData.image?.cover?.url ??
                                  basePlantData.image?.cover?.url,
                              url: sortUrl,
                              about: {
                                  '@type': 'Thing',
                                  name: basePlantData.information.name,
                              },
                          }
                }
            />
            <Stack spacing={8}>
                <PublicBreadcrumbs
                    items={[
                        { label: 'Biljke', href: KnownPages.Plants },
                        {
                            label: basePlantData.information.name,
                            href: basePlantPath,
                        },
                        {
                            label: 'Sorte',
                            href: `${basePlantPath}#sorte`,
                        },
                        { label: sortData.information.name },
                    ]}
                />
                <PlantPageHeader
                    operations={operations}
                    plant={basePlantData}
                    sort={sortData}
                    sowingOffer={sowingOffer}
                    overviewEditTarget={{
                        entityTypeName: 'plantSort',
                        entityId: sortData.id,
                        publicPath: sortPath,
                    }}
                />
                {informationSections
                    .filter((section) => section.avaialble)
                    .map((section) => (
                        <InformationSection
                            key={section.id}
                            id={section.id}
                            plantId={basePlantData.id}
                            header={section.header}
                            content={basePlantData.information[section.id]}
                            sortContent={sortData.information[section.id]}
                            operations={basePlantData.information.operations}
                            attributeCards={getAttributeCardsForSection(
                                section.id,
                            )}
                            editEntityTypeName="plantSort"
                            editEntityId={sortData.id}
                            editPublicPath={sortPath}
                            editSectionKey={section.id}
                            editEntityName={sortData.information.name}
                        />
                    ))}
                <PlantTips plant={basePlantData} publicPath={sortPath} />
                <PlantHealthSection
                    health={health}
                    plantId={basePlantData.id}
                    plantName={basePlantData.information.name}
                    publicPath={sortPath}
                />
                <PlantRelationshipsSection
                    editTarget={{
                        entityTypeName: 'plantSort',
                        entityId: sortData.id,
                        publicPath: sortPath,
                        entityName: sortData.information.name,
                    }}
                    relationships={relationships}
                />
                <PlantSortSeedsList plantSortId={sortData.id} />
                <PlantFurtherReading />
                <RelatedFaq placement="plant" />
                <PageContributors
                    edit={{
                        entityTypeName: 'plantSort',
                        entityId: sortData.id,
                        publicPath: sortPath,
                        entityName: sortData.information.name,
                    }}
                />
                <Row spacing={4}>
                    <Typography level="body1">
                        Jesu li ti informacije o ovoj biljci korisne?
                    </Typography>
                    <FeedbackModal
                        topic="www/plants/sorts/details"
                        data={{
                            plantId: basePlantData.id,
                            plantAlias: alias,
                            sortId: sortData.id,
                            sortAlias: sort,
                        }}
                    />
                </Row>
            </Stack>
            {sowingOffer.href && sowingOffer.price !== null && (
                <PlantStickyBuyBar
                    href={sowingOffer.href}
                    price={sowingOffer.price}
                    plantName={sortData.information.name}
                />
            )}
        </div>
    );
    return (
        <DirectoryContributors
            entityTypeName="plantSort"
            entityId={sortData.id}
        >
            {content}
        </DirectoryContributors>
    );
}
