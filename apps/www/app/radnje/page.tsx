import { PLANT_STAGES } from '@gredice/js/plants';
import { GameToolsIcon } from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { DirectoryHeader } from '../../components/shared/DirectoryHeader';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { PageFilterInput } from '../../components/shared/PageFilterInput';
import { StartingPriceHighlightChip } from '../../components/shared/StartingPriceHighlightChip';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { serviceProvider } from '../../components/shared/seo/publicServices';
import { StructuredDataScript } from '../../components/shared/seo/StructuredDataScript';
import { getOperationPriceAvailability } from '../../lib/operationPricing';
import { getOperationsData } from '../../lib/plants/getOperationsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { merchantReturnPolicy } from '../../src/merchantReturnPolicy';
import { OperationStagesNav } from './OperationStagesNav';
import { OperationsList } from './OperationsList';
import {
    getAvailableOperationStages,
    operationMatchesSearch,
} from './operationFilters';

const pageDescription = `Sve što trebaš znati o radnjama koje možeš obavljati u svojim gredicama.`;
const pageCategory = 'Vrtlarske radnje';
export const revalidate = 86400;
export const metadata: Metadata = createPublicMetadata({
    title: 'Radnje',
    description: pageDescription,
    path: KnownPages.Operations,
    category: pageCategory,
});

export default async function OperationsPage({
    searchParams,
}: PageProps<'/radnje'>) {
    const params = await searchParams;
    const search = Array.isArray(params.pretraga)
        ? (params.pretraga[0] ?? '')
        : (params.pretraga ?? '');
    const operationsData = await getOperationsData();
    const filteredOperations = operationsData.filter((operation) =>
        operationMatchesSearch(operation, search),
    );
    const publicOperations = filteredOperations.filter(
        (operation) => operation.attributes.internal !== true,
    );
    const availableStages = getAvailableOperationStages(publicOperations);
    const suggestionStages = PLANT_STAGES.flatMap((stageDefinition) => {
        const stage = operationsData.find(
            (operation) =>
                operation.attributes.stage?.information?.name ===
                stageDefinition.name,
        )?.attributes.stage;
        return stage
            ? [
                  {
                      id: stage.id,
                      label: stage.information.label,
                      name: stageDefinition.name,
                  },
              ]
            : [];
    });
    const orderedOperations = availableStages.flatMap((stage) =>
        publicOperations
            .filter(
                (operation) =>
                    operation.attributes.stage?.information?.name ===
                    stage.name,
            )
            .sort((left, right) =>
                left.information.label.localeCompare(right.information.label),
            ),
    );
    const stageNavOperations = operationsData
        .filter((operation) => operation.attributes.internal !== true)
        .map((operation) => ({
            information: { label: operation.information.label },
            attributes: {
                stage: {
                    information: {
                        name: operation.attributes.stage?.information?.name,
                    },
                },
            },
        }));

    return (
        <Stack spacing={6} className="pb-12">
            <StructuredDataScript
                data={{
                    '@context': 'https://schema.org',
                    '@type': 'ItemList',
                    name: 'Radnje',
                    itemListElement: orderedOperations.map(
                        (operation, index) => ({
                            '@type': 'ListItem',
                            position: index + 1,
                            item: {
                                '@type': 'Service',
                                name: operation.information.label,
                                category: 'Vrtlarska radnja',
                                url: `https://www.gredice.com${KnownPages.Operation(operation.information.label)}`,
                                image: operation.image?.cover?.url,
                                provider: serviceProvider,
                                ...(getOperationPriceAvailability(operation) ===
                                'available'
                                    ? {
                                          offers: {
                                              '@type': 'Offer',
                                              price: operation.prices.perOperation.toFixed(
                                                  2,
                                              ),
                                              priceCurrency: 'EUR',
                                              hasMerchantReturnPolicy:
                                                  merchantReturnPolicy,
                                          },
                                      }
                                    : {}),
                            },
                        }),
                    ),
                }}
            />
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: 'Radnje' },
                ]}
            />
            <DirectoryHeader
                visual={<GameToolsIcon aria-hidden className="size-full" />}
                highlight={
                    <Suspense fallback={null}>
                        <StartingPriceHighlightChip
                            kind="operation"
                            href={KnownPages.Pricing}
                        />
                    </Suspense>
                }
                tagline={pageCategory}
                header="Radnje"
                subHeader={pageDescription}
            >
                <Suspense>
                    <PageFilterInput
                        searchParamName="pretraga"
                        placeholder="Pretraži radnje..."
                        fieldName="operation-search"
                        initialValue={search}
                        className="w-full [&>div]:bg-card"
                    />
                </Suspense>
            </DirectoryHeader>
            <OperationStagesNav
                operations={stageNavOperations}
                initialSearch={search}
            />
            <OperationsList
                operationsData={operationsData}
                initialSearch={search}
                suggestionStages={suggestionStages}
            />
            <RelatedFaq placement="operations" />
            <Row spacing={4}>
                <Typography level="body1">
                    Jesu li ti informacije o radnjama korisne?
                </Typography>
                <FeedbackModal topic="www/operations" />
            </Row>
        </Stack>
    );
}
