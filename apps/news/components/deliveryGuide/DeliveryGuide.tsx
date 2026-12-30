import { slugify } from '@gredice/js/slug';
import { Accordion } from '@gredice/ui/Accordion';
import { Container } from '@gredice/ui/Container';
import { cmsImageObjectPosition } from '@gredice/ui/cms';
import { GameGardenPlanIcon } from '@gredice/ui/GameIcons';
import { Markdown } from '@gredice/ui/Markdown';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import type { DeliveryGuideData } from '../../lib/deliveryGuide';
import type { NewsDetail } from '../../lib/news';
import styles from './DeliveryGuide.module.css';
import { DeliveryGuideHero, guideArtwork } from './DeliveryGuideHero';
import { DeliveryGuideSection } from './DeliveryGuideSection';
import { DeliveryPrices } from './DeliveryPrices';
import { DeliverySteps } from './DeliverySteps';

export function DeliveryGuide({
    entry,
    sections,
    viewTransitionName,
    children,
}: {
    entry: NewsDetail;
    sections: DeliveryGuideData;
    viewTransitionName?: string;
    children: ReactNode;
}) {
    const target =
        sections.kind === 'price'
            ? slugify(sections.prices.header)
            : sections.kind === 'harvest'
              ? slugify(sections.steps.header)
              : 'usporedba';
    return (
        <Container className="grid grid-cols-1 gap-12 pb-12 sm:gap-16 lg:gap-20">
            <header
                className="news-card-view-transition min-w-0 pt-3"
                style={viewTransitionName ? { viewTransitionName } : undefined}
            >
                {children}
                <DeliveryGuideHero
                    entry={entry}
                    kind={sections.kind}
                    target={target}
                />
            </header>
            <div
                className={cx(
                    'grid items-center gap-8',
                    entry.metaImageUrl && 'lg:grid-cols-2 lg:gap-14',
                )}
            >
                <DeliveryGuideSection {...sections.intro} />
                {entry.metaImageUrl && (
                    // biome-ignore lint/performance/noImgElement: CMS images are remote author content.
                    <img
                        src={entry.metaImageUrl}
                        alt={guideArtwork[sections.kind].photoAlt}
                        loading="lazy"
                        className="aspect-[16/9] w-full rounded-2xl border border-tertiary object-cover lg:order-first"
                        style={{
                            objectPosition: cmsImageObjectPosition(
                                entry.metaImagePoiX,
                                entry.metaImagePoiY,
                            ),
                        }}
                    />
                )}
            </div>
            {sections.kind === 'price' && (
                <DeliveryGuideSection {...sections.prices}>
                    <DeliveryPrices
                        rows={sections.prices.features}
                        labelledBy={target}
                    />
                </DeliveryGuideSection>
            )}
            {sections.kind === 'harvest' && (
                <DeliveryGuideSection {...sections.steps}>
                    <DeliverySteps steps={sections.steps.features} />
                </DeliveryGuideSection>
            )}
            <Markdown
                id={sections.kind === 'basket' ? target : undefined}
                size="md"
                className={cx(styles.comparison, 'min-w-0 text-pretty')}
            >
                {sections.markdown}
            </Markdown>
            <div className="grid gap-8">
                {sections.kind === 'basket' && (
                    <DeliveryGuideSection {...sections.checklist} />
                )}
                {sections.kind === 'price' && (
                    <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr] lg:gap-14">
                        <DeliveryGuideSection {...sections.faq} />
                        <div className="grid min-w-0 gap-4">
                            {sections.faq.features.map((item) => (
                                <Accordion
                                    key={item.header}
                                    defaultOpen
                                    className="rounded-2xl border-tertiary"
                                >
                                    <Typography component="span" semiBold>
                                        {item.header}
                                    </Typography>
                                    {typeof item.description === 'string' ? (
                                        <Markdown size="md">
                                            {item.description}
                                        </Markdown>
                                    ) : (
                                        item.description
                                    )}
                                </Accordion>
                            ))}
                        </div>
                    </div>
                )}
                {sections.kind === 'harvest' && (
                    <div className="flex items-center justify-between gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-6 sm:p-10">
                        <DeliveryGuideSection {...sections.action} />
                        <GameGardenPlanIcon
                            aria-hidden
                            className="hidden size-36 shrink-0 sm:block lg:size-44"
                        />
                    </div>
                )}
                {entry.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {entry.tags.map((tag) => (
                            <span
                                key={tag}
                                className="rounded-full border border-tertiary bg-card px-3 py-1 text-xs font-medium"
                            >
                                {tag}
                            </span>
                        ))}
                    </div>
                )}
            </div>
        </Container>
    );
}
