import { Container } from '@gredice/ui/Container';
import { cmsImageObjectPosition } from '@gredice/ui/cms';
import { Markdown } from '@gredice/ui/Markdown';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import type { basketGuideSections } from '../../lib/basketGuide';
import type { NewsDetail } from '../../lib/news';
import styles from './BasketGuide.module.css';
import { BasketGuideHero } from './BasketGuideHero';
import { BasketGuideSection } from './BasketGuideSection';

export function BasketGuide({
    entry,
    sections,
    viewTransitionName,
    children,
}: {
    entry: NewsDetail;
    sections: NonNullable<ReturnType<typeof basketGuideSections>>;
    viewTransitionName?: string;
    children: ReactNode;
}) {
    return (
        <Container className="grid grid-cols-1 gap-12 pb-12 sm:gap-16 lg:gap-20">
            <header
                className="news-card-view-transition min-w-0 pt-3"
                style={viewTransitionName ? { viewTransitionName } : undefined}
            >
                {children}
                <BasketGuideHero entry={entry} />
            </header>
            <div
                className={cx(
                    'grid items-center gap-8',
                    entry.metaImageUrl && 'lg:grid-cols-2 lg:gap-14',
                )}
            >
                <BasketGuideSection {...sections.intro} />
                {entry.metaImageUrl && (
                    // biome-ignore lint/performance/noImgElement: CMS images are remote author content.
                    <img
                        src={entry.metaImageUrl}
                        alt="Podignute gredice pripremljene za sadnju na farmi Gredice"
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
            <Markdown
                id="usporedba"
                size="md"
                className={cx(styles.comparison, 'min-w-0 text-pretty')}
            >
                {sections.markdown}
            </Markdown>
            <div className="grid gap-8">
                <BasketGuideSection {...sections.checklist} />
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
