import { adviceLabel } from '@gredice/js/advice';
import { decodeRouteParam } from '@gredice/js/uri';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DirectoryContributors } from '../../../components/community-edits/DirectoryContributors';
import { PageContributors } from '../../../components/community-edits/PageContributors';
import { RelatedFaq } from '../../../components/faq/RelatedFaq';
import { FeedbackModal } from '../../../components/shared/feedback/FeedbackModal';
import { PublicBreadcrumbs } from '../../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../../components/shared/seo/StructuredDataScript';
import { getOperationsData } from '../../../lib/plants/getOperationsData';
import { getPlantsData } from '../../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { merchantReturnPolicy } from '../../../src/merchantReturnPolicy';
import { matchesPageAlias } from '../../../src/pageAliases';
import { PlantGuideLinks } from '../PlantGuideLinks';
import { GrowthAttributeCards } from './GrowthAttributeCards';
import { getPlantInforationSections } from './getPlantInforationSections';
import { HarvestAttributeCards } from './HarvestAttributeCards';
import { InformationSection } from './InformationSection';
import { PlantFurtherReading } from './PlantFurtherReading';
import { PlantHealthSection } from './PlantHealthSection';
import { PlantObservations } from './PlantObservations';
import { PlantPageHeader } from './PlantPageHeader';
import { PlantRelationshipsSection } from './PlantRelationshipsSection';
import { PlantSortsList } from './PlantSortsList';
import { PlantStickyBuyBar } from './PlantStickyBuyBar';
import { PlantTips } from './PlantTips';
import {
    getPlantSowingOffer,
    plantingPriceSpecification,
} from './plantSowingOfferData';
import { SowingAttributeCards } from './SowingAttributeCards';
import { WateringAttributeCards } from './WateringAttributeCards';

export const revalidate = 86400;

// Generate only visited aliases. Directory edits invalidate the whole route pattern.
export function generateStaticParams() {
    return [];
}

export async function generateMetadata(
    props: PageProps<'/biljke/[alias]'>,
): Promise<Metadata> {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const plant = (await getPlantsData())?.find((plant) =>
        matchesPageAlias(plant.information.name, alias, plant.slug),
    );
    if (!plant) {
        notFound();
    }
    return createPublicMetadata({
        title: plant.information.name,
        description: plant.information.description,
        path: KnownPages.Plant(plant.slug || plant.information.name),
        category: 'Biljka',
        imageUrl: plant.image?.cover?.url,
        imageAlt: `Fotografija biljke ${plant.information.name}`,
    });
}

export default async function PlantPage(props: PageProps<'/biljke/[alias]'>) {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    if (!alias) {
        notFound();
    }

    const plant = (await getPlantsData())?.find((plant) =>
        matchesPageAlias(plant.information.name, alias, plant.slug),
    );
    if (!plant) {
        notFound();
    }

    const operations = await getOperationsData();
    const informationSections = getPlantInforationSections(
        plant,
        undefined,
        operations,
    );
    const sowingOffer = getPlantSowingOffer(plant);
    const plantPath = KnownPages.Plant(plant.slug || plant.information.name);
    const plantUrl = `https://www.gredice.com${plantPath}`;

    // Map section IDs to their corresponding attribute cards
    const getAttributeCardsForSection = (sectionId: string) => {
        switch (sectionId) {
            case 'sowing':
                return <SowingAttributeCards attributes={plant.attributes} />;
            case 'growth':
                return <GrowthAttributeCards attributes={plant.attributes} />;
            case 'watering':
                return <WateringAttributeCards attributes={plant.attributes} />;
            case 'harvest':
                return (
                    <HarvestAttributeCards
                        attributes={plant.attributes}
                        calendar={plant.calendar}
                        plantName={plant.information.name}
                    />
                );
            default:
                return undefined;
        }
    };

    const content = (
        <div className="py-8">
            <StructuredDataScript
                data={
                    sowingOffer.price !== null
                        ? {
                              '@context': 'https://schema.org',
                              '@type': 'Product',
                              name: plant.information.name,
                              description: plant.information.description,
                              category: 'Biljka',
                              image: plant.image?.cover?.url,
                              brand: {
                                  '@type': 'Brand',
                                  name: 'Gredice',
                              },
                              url: plantUrl,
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
                                  url: plantUrl,
                                  hasMerchantReturnPolicy: merchantReturnPolicy,
                              },
                          }
                        : {
                              '@context': 'https://schema.org',
                              '@type': 'WebPage',
                              name: plant.information.name,
                              description: plant.information.description,
                              image: plant.image?.cover?.url,
                              url: plantUrl,
                              mainEntity: {
                                  '@type': 'Thing',
                                  '@id': `${plantUrl}#plant`,
                                  name: plant.information.name,
                                  description: plant.information.description,
                                  image: plant.image?.cover?.url,
                                  url: plantUrl,
                              },
                          }
                }
            />
            <Stack spacing={8}>
                <PublicBreadcrumbs
                    items={[
                        { label: adviceLabel, href: KnownPages.Advice },
                        { label: 'Biljke', href: KnownPages.Plants },
                        { label: plant.information.name },
                    ]}
                />
                <PlantPageHeader
                    operations={operations}
                    plant={plant}
                    sowingOffer={sowingOffer}
                    overviewEditTarget={{
                        entityTypeName: 'plant',
                        entityId: plant.id,
                        publicPath: plantPath,
                    }}
                />
                <PlantSortsList
                    basePlantName={plant.information.name}
                    basePlantId={plant.id}
                />
                {informationSections
                    .filter((section) => section.avaialble)
                    .map((section) => (
                        <InformationSection
                            key={section.id}
                            id={section.id}
                            plantId={plant.id}
                            header={section.header}
                            content={plant.information[section.id]}
                            operations={plant.information.operations}
                            attributeCards={getAttributeCardsForSection(
                                section.id,
                            )}
                            editEntityTypeName="plant"
                            editEntityId={plant.id}
                            editPublicPath={plantPath}
                            editSectionKey={section.id}
                            editEntityName={plant.information.name}
                        />
                    ))}
                <PlantObservations plantId={plant.id} />
                <PlantTips plant={plant} publicPath={plantPath} />
                <PlantHealthSection
                    health={plant.health}
                    plantId={plant.id}
                    plantName={plant.information.name}
                    publicPath={plantPath}
                />
                <PlantRelationshipsSection
                    editTarget={{
                        entityTypeName: 'plant',
                        entityId: plant.id,
                        publicPath: plantPath,
                        entityName: plant.information.name,
                    }}
                    relationships={plant.relationships}
                />
                <PlantFurtherReading />
                <PlantGuideLinks plantSlug={plant.slug || alias} />
                <RelatedFaq placement="plant" />
                <PageContributors
                    edit={{
                        entityTypeName: 'plant',
                        entityId: plant.id,
                        publicPath: plantPath,
                        entityName: plant.information.name,
                    }}
                />
                <Row spacing={4}>
                    <Typography level="body1">
                        Jesu li ti informacije o ovoj biljci korisne?
                    </Typography>
                    <FeedbackModal
                        topic="www/plants/details"
                        data={{
                            plantId: plant.id,
                            plantAlias: alias,
                        }}
                    />
                </Row>
            </Stack>
            {sowingOffer.href && sowingOffer.price !== null && (
                <PlantStickyBuyBar
                    href={sowingOffer.href}
                    price={sowingOffer.price}
                    plantName={plant.information.name}
                />
            )}
        </div>
    );
    return (
        <DirectoryContributors entityTypeName="plant" entityId={plant.id}>
            {content}
        </DirectoryContributors>
    );
}
