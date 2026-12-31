import {
    gardenActionUrl,
    isGardenOperationApplication,
} from '@gredice/js/gardenActions';
import { getHarvestOperationRemovalDisclaimer } from '@gredice/js/plants';
import { decodeRouteParam } from '@gredice/js/uri';
import { GameReceiptIcon } from '@gredice/ui/GameIcons';
import { Markdown } from '@gredice/ui/Markdown';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { OperationImage } from '@gredice/ui/OperationImage';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PriceAttributeCard } from '../../../components/attributes/PriceAttributeCard';
import { DirectoryContributors } from '../../../components/community-edits/DirectoryContributors';
import { PageContributors } from '../../../components/community-edits/PageContributors';
import { SectionContributionBar } from '../../../components/community-edits/SectionContributionBar';
import { RelatedFaq } from '../../../components/faq/RelatedFaq';
import { DirectoryHeader } from '../../../components/shared/DirectoryHeader';
import { FeedbackModal } from '../../../components/shared/feedback/FeedbackModal';
import { PublicBreadcrumbs } from '../../../components/shared/seo/PublicBreadcrumbs';
import { serviceProvider } from '../../../components/shared/seo/publicServices';
import { StructuredDataScript } from '../../../components/shared/seo/StructuredDataScript';
import { getOperationPriceAvailability } from '../../../lib/operationPricing';
import { getOperationsData } from '../../../lib/plants/getOperationsData';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { merchantReturnPolicy } from '../../../src/merchantReturnPolicy';
import { matchesPageAlias } from '../../../src/pageAliases';
import { getOperationImageViewTransitionName } from '../operationViewTransition';
import { OperationApplicationsList } from './OperationApplicationsList';
import { OperationAttributesCards } from './OperationAttributesCards';

const pageCategory = 'Vrtlarska radnja';

export const revalidate = 86400;

// Generate only visited aliases. Directory edits invalidate the whole route pattern.
export function generateStaticParams() {
    return [];
}

export async function generateMetadata(
    props: PageProps<'/radnje/[alias]'>,
): Promise<Metadata> {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const operationData = await getOperationsData();
    const operation = operationData?.find((op) =>
        matchesPageAlias(op.information.label, alias, op.slug),
    );
    if (!operation) {
        notFound();
    }
    return createPublicMetadata({
        title: operation.information.label,
        description: operation.information.shortDescription,
        path: KnownPages.Operation(
            operation.slug || operation.information.label,
        ),
        category: pageCategory,
        imageUrl: operation.image?.cover?.url,
        imageAlt: `Prikaz radnje ${operation.information.label}`,
    });
}

export default async function OperationPage(
    props: PageProps<'/radnje/[alias]'>,
) {
    const { alias: aliasUnescaped } = await props.params;
    const alias = decodeRouteParam(aliasUnescaped);
    const operationsData = await getOperationsData();
    const operation = operationsData?.find((op) =>
        matchesPageAlias(op.information.label, alias, op.slug),
    );
    if (!operation) {
        notFound();
    }
    const isHarvestOperation =
        operation.attributes.stage.information?.name === 'harvest';
    const harvestPlantRemovalDescription = isHarvestOperation
        ? getHarvestOperationRemovalDisclaimer(operation.actions?.removePlant)
        : null;
    const operationPath = KnownPages.Operation(
        operation.slug || operation.information.label,
    );
    const priceAvailability = getOperationPriceAvailability(operation);
    const editTarget = {
        entityTypeName: 'operation',
        entityId: operation.id,
        publicPath: operationPath,
        entityName: operation.information.label,
    } as const;
    const feedbackData = {
        operationId: operation.id,
        operationAlias: operation.information.label,
    };

    const content = (
        <div className="operation-page pb-12">
            <StructuredDataScript
                data={{
                    '@context': 'https://schema.org',
                    '@type': 'Service',
                    name: operation.information.label,
                    description:
                        operation.information.shortDescription ??
                        operation.information.description,
                    serviceType: 'Vrtlarska radnja',
                    image: operation.image?.cover?.url,
                    provider: serviceProvider,
                    url: `https://www.gredice.com${operationPath}`,
                    ...(priceAvailability === 'available'
                        ? {
                              offers: {
                                  '@type': 'Offer',
                                  price: operation.prices.perOperation.toFixed(
                                      2,
                                  ),
                                  priceCurrency: 'EUR',
                                  availability: 'https://schema.org/InStock',
                                  url: `https://www.gredice.com${operationPath}`,
                                  hasMerchantReturnPolicy: merchantReturnPolicy,
                              },
                          }
                        : {}),
                }}
            />
            <Stack spacing={8}>
                <PublicBreadcrumbs
                    items={[
                        { label: 'Radnje', href: KnownPages.Operations },
                        { label: operation.information.label },
                    ]}
                />
                <DirectoryHeader
                    visual={
                        <span
                            className="public-content-card-view-transition inline-flex size-full"
                            style={{
                                viewTransitionName:
                                    getOperationImageViewTransitionName(
                                        operation.id,
                                    ),
                            }}
                        >
                            <OperationImage
                                variant="game"
                                operation={operation}
                                size={192}
                                className="size-full!"
                            />
                        </span>
                    }
                    tagline={pageCategory}
                    header={operation.information.label}
                    subHeader={operation.information.shortDescription}
                >
                    {operation.attributes.internal !== true &&
                    isGardenOperationApplication(
                        operation.attributes.application,
                    ) ? (
                        <NavigatingButton
                            href={gardenActionUrl(KnownPages.GardenApp, {
                                type: 'operation',
                                operationId: operation.id,
                            })}
                            color="brand"
                            className="w-full"
                        >
                            Moj vrt
                        </NavigatingButton>
                    ) : undefined}
                </DirectoryHeader>
                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10">
                    <Stack spacing={3}>
                        <Typography level="h2" className="text-2xl">
                            Informacije
                        </Typography>
                        <Stack spacing={2}>
                            <PriceAttributeCard
                                icon={<GameReceiptIcon aria-hidden />}
                                header="Cijena"
                                currentPrice={operation.prices.perOperation}
                                availability={priceAvailability}
                            />
                            <SectionContributionBar
                                feedback={{
                                    topic: 'www/operations/information',
                                    data: feedbackData,
                                }}
                                edit={{
                                    ...editTarget,
                                    sectionKey: 'overview',
                                    sectionLabel: 'Pregled',
                                }}
                            />
                            {priceAvailability === 'available' && (
                                <Typography level="body2" secondary>
                                    Usluga nije ispunila očekivanja? Dostupan je{' '}
                                    <Link
                                        className="underline"
                                        href={KnownPages.Refunds}
                                    >
                                        povrat novca do 30 dana
                                    </Link>
                                    .
                                </Typography>
                            )}
                            {harvestPlantRemovalDescription && (
                                <Typography level="body2" secondary>
                                    {harvestPlantRemovalDescription}
                                </Typography>
                            )}
                        </Stack>
                    </Stack>
                    <Stack spacing={3}>
                        <Typography level="h2" className="text-2xl">
                            Svojstva
                        </Typography>
                        <Stack spacing={2}>
                            <OperationAttributesCards
                                attributes={operation.attributes}
                            />
                            <SectionContributionBar
                                feedback={{
                                    topic: 'www/operations/attributes',
                                    data: feedbackData,
                                }}
                                edit={{
                                    ...editTarget,
                                    sectionKey: 'attributes',
                                    sectionLabel: 'Svojstva',
                                }}
                            />
                        </Stack>
                    </Stack>
                </div>
                <div className="grid grid-cols-1 items-start gap-6 border-t pt-8 lg:grid-cols-2 lg:gap-10">
                    <Stack spacing={3} className="min-w-0">
                        <Typography level="h2" className="text-2xl">
                            Opis
                        </Typography>
                        <Markdown size="md">
                            {operation.information.description ||
                                'Nema opisa za ovu radnju.'}
                        </Markdown>
                        <SectionContributionBar
                            feedback={{
                                topic: 'www/operations/description',
                                data: feedbackData,
                            }}
                            edit={{
                                ...editTarget,
                                sectionKey: 'description',
                                sectionLabel: 'Opis',
                            }}
                        />
                    </Stack>
                    <Stack spacing={3} className="min-w-0">
                        <Typography level="h2" className="text-2xl">
                            Postupak
                        </Typography>
                        <Markdown size="md">
                            {operation.information.instructions ||
                                'Nema postupka za ovu radnju.'}
                        </Markdown>
                        <SectionContributionBar
                            feedback={{
                                topic: 'www/operations/instructions',
                                data: feedbackData,
                            }}
                            edit={{
                                ...editTarget,
                                sectionKey: 'instructions',
                                sectionLabel: 'Postupak',
                            }}
                        />
                    </Stack>
                </div>
                <div>
                    <Typography level="h2" className="text-2xl">
                        Dostupno za
                    </Typography>
                    <OperationApplicationsList operationId={operation.id} />
                </div>
                <RelatedFaq placement="operations" />
                <PageContributors edit={editTarget} />
                <Row spacing={4}>
                    <Typography level="body1">
                        Jesu li ti informacije o ovoj radnji korisne?
                    </Typography>
                    <FeedbackModal
                        topic="www/operations/details"
                        data={{
                            operationId: operation.id,
                            operationAlias: operation.information.label,
                        }}
                    />
                </Row>
            </Stack>
        </div>
    );
    return (
        <DirectoryContributors
            entityTypeName="operation"
            entityId={operation.id}
        >
            {content}
        </DirectoryContributors>
    );
}
