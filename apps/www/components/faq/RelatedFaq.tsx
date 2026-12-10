import type { ComponentProps } from 'react';
import { cacheLandingDirectoryData } from '../../app/cacheLandingData';
import { getFaqData } from '../../lib/plants/getFaqData';
import { FaqSectionView } from './FaqSectionView';
import { faqPlacements } from './faqPlacements';

const getLandingFaqData = cacheLandingDirectoryData('faq', getFaqData);

export async function RelatedFaq({
    placement,
    layout,
}: {
    placement: keyof typeof faqPlacements;
    layout?: ComponentProps<typeof FaqSectionView>['layout'];
}) {
    const { title, slugs } = faqPlacements[placement];
    const entries =
        placement === 'home' ? await getLandingFaqData() : await getFaqData();
    const bySlug = new Map(entries.map((entry) => [entry.slug, entry]));
    return (
        <FaqSectionView
            layout={layout}
            title={title}
            entries={slugs.flatMap((slug) => {
                const entry = bySlug.get(slug);
                return entry ? [entry] : [];
            })}
        />
    );
}
