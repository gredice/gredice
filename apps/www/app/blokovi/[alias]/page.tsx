import { orderBy } from '@gredice/js/arrays';
import { decodeRouteParam } from '@gredice/js/uri';
import { ListHeader } from '@gredice/ui/List';
import { Markdown } from '@gredice/ui/Markdown';
import { Row } from '@gredice/ui/Row';
import { SplitView } from '@gredice/ui/SplitView';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DirectoryContributors } from '../../../components/community-edits/DirectoryContributors';
import { PageContributors } from '../../../components/community-edits/PageContributors';
import { SectionContributionBar } from '../../../components/community-edits/SectionContributionBar';
import { DirectoryHeader } from '../../../components/shared/DirectoryHeader';
import { FeedbackModal } from '../../../components/shared/feedback/FeedbackModal';
import { PublicBlockImage as BlockImage } from '../../../components/shared/PublicBlockImage';
import { PublicBreadcrumbs } from '../../../components/shared/seo/PublicBreadcrumbs';
import {
    blockPageDescription,
    blockPageTitle,
    blockVirtualItemNote,
} from '../../../lib/blocks/blockPagePresentation';
import {
    getBlockRouteAlias,
    resolveBlockRoute,
} from '../../../lib/blocks/blockRoute';
import { getBlocksData } from '../../../lib/blocks/getBlocksData';
import { compareCatalogueLabels } from '../../../lib/catalogueOrder';
import { createPublicMetadata } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { BlockAttributeCards } from './BlockAttributeCards';
import { BlocksList } from './BlocksList';

const pageCategory = 'Vrtni blok';

export const revalidate = 86400;

// Generate only visited aliases. Directory edits invalidate the whole route pattern.
export function generateStaticParams() {
    return [];
}

export async function generateMetadata(
    props: PageProps<'/blokovi/[alias]'>,
): Promise<Metadata> {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    const blockData = await getBlocksData();
    const block = resolveBlockRoute(blockData, alias);
    if (!block) {
        notFound();
    }
    return createPublicMetadata({
        title: blockPageTitle(block),
        description: blockPageDescription(block),
        path: KnownPages.Block(getBlockRouteAlias(block)),
        category: pageCategory,
        imageUrl: block.image?.cover?.url,
        imageAlt: `Prikaz bloka ${block.information.label}`,
    });
}

export default async function BlockPage(props: PageProps<'/blokovi/[alias]'>) {
    const { alias: aliasUnescaped } = await props.params;
    const alias = aliasUnescaped ? decodeRouteParam(aliasUnescaped) : null;
    if (!alias) {
        notFound();
    }

    // TODO: Query API for single entities with filter on 'label' attribute
    const blockData = await getBlocksData();
    const entity = resolveBlockRoute(blockData, alias);
    if (!entity) {
        notFound();
    }
    const blockPath = KnownPages.Block(getBlockRouteAlias(entity));
    const editTarget = {
        entityTypeName: 'block',
        entityId: entity.id,
        publicPath: blockPath,
        entityName: entity.information.label,
    } as const;
    const feedbackData = { blockName: entity.information.name };

    const content = (
        <div className="space-y-6 pb-12">
            <PublicBreadcrumbs
                items={[
                    { label: 'Blokovi', href: KnownPages.Blocks },
                    { label: entity.information.label },
                ]}
            />
            <SplitView minSize={220} maxSize={400}>
                <Stack
                    spacing={2}
                    className="md:sticky md:top-24 md:max-h-[calc(100dvh-8rem)] md:overflow-y-auto md:pr-4"
                >
                    <ListHeader header="Blokovi" className="hidden md:block" />
                    <BlocksList
                        blockData={orderBy(blockData, compareCatalogueLabels)}
                        selectedLabel={entity.information.label}
                    />
                </Stack>
                <Stack spacing={6} className="pt-4 md:pt-0 md:pl-6">
                    <DirectoryHeader
                        visual={
                            <BlockImage
                                blockName={entity.information.name}
                                alt={entity.information.label}
                                className="size-full object-contain"
                                width={192}
                                height={192}
                            />
                        }
                        tagline={pageCategory}
                        header={entity.information.label}
                        subHeader={
                            <>
                                {entity.information.shortDescription}
                                <span className="mt-2 block text-sm">
                                    {blockVirtualItemNote}
                                </span>
                            </>
                        }
                    />
                    <SectionContributionBar
                        feedback={{
                            topic: 'www/blocks/information',
                            data: feedbackData,
                        }}
                        edit={{
                            ...editTarget,
                            sectionKey: 'overview',
                            sectionLabel: 'Pregled',
                        }}
                    />
                    <Stack spacing={3}>
                        <Typography level="h2" className="text-2xl">
                            Svojstva
                        </Typography>
                        <BlockAttributeCards {...entity} />
                        <SectionContributionBar
                            feedback={{
                                topic: 'www/blocks/attributes',
                                data: feedbackData,
                            }}
                            edit={{
                                ...editTarget,
                                sectionKey: 'attributes',
                                sectionLabel: 'Svojstva',
                            }}
                        />
                    </Stack>
                    <Stack spacing={3} className="max-w-prose">
                        <Typography level="h2" className="text-2xl">
                            Opis
                        </Typography>
                        <Markdown size="md">
                            {entity.information.fullDescription}
                        </Markdown>
                        <SectionContributionBar
                            feedback={{
                                topic: 'www/blocks/description',
                                data: feedbackData,
                            }}
                            edit={{
                                ...editTarget,
                                sectionKey: 'description',
                                sectionLabel: 'Opis',
                            }}
                        />
                    </Stack>
                    <PageContributors edit={editTarget} />
                    <Row spacing={4}>
                        <Typography level="body1">
                            Jesu li ti informacije korisne?
                        </Typography>
                        <FeedbackModal
                            topic="www/blocks/details"
                            data={feedbackData}
                        />
                    </Row>
                </Stack>
            </SplitView>
        </div>
    );
    return (
        <DirectoryContributors entityTypeName="block" entityId={entity.id}>
            {content}
        </DirectoryContributors>
    );
}
