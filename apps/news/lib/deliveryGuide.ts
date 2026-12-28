import type { SectionData } from '@gredice/ui/cms';

type ListSection = SectionData & { header: string; features: SectionData[] };

export type DeliveryGuideData = {
    intro: SectionData;
    markdown: string;
} & (
    | { kind: 'basket'; checklist: ListSection }
    | { kind: 'price'; prices: ListSection; faq: ListSection }
    | { kind: 'harvest'; steps: ListSection; action: SectionData }
);

function hasCustomContent(section: SectionData) {
    return (
        section.renderMode ||
        section.renderMaxWidth ||
        section.asset ||
        section.assetUrl ||
        section.assetDarkUrl ||
        section.iconName ||
        section.ctas?.some((cta) => cta.icon || cta.iconName)
    );
}

function isMarkdown(section: SectionData) {
    return (
        section.component === 'MarkdownBlock' &&
        !section.header &&
        !section.description &&
        !section.features?.length &&
        !section.ctas?.length &&
        !section.tagline
    );
}

function isList(
    section: SectionData,
    component: string,
): section is ListSection {
    return (
        section.component === component &&
        !!section.header &&
        !!section.features?.length &&
        section.features.every(
            (item) =>
                !!item.header &&
                !hasCustomContent(item) &&
                !item.ctas?.length &&
                !item.features?.length &&
                (!item.tagline || component === 'DataTable'),
        )
    );
}

// The CMS owns the article copy and order. Delegate changed structures and
// custom media to the complete CMS renderer instead of dropping a block.
export function deliveryGuideSections(
    slug: string,
    sections: SectionData[],
): DeliveryGuideData | undefined {
    const [intro, second, third, fourth] = sections;
    if (
        intro?.component !== 'TextBlock' ||
        !intro.header ||
        intro.features?.length ||
        sections.some(hasCustomContent)
    ) {
        return;
    }
    if (
        slug === 'novosti/povrtna-kosarica-ili-vlastita-gredica' &&
        sections.length === 3 &&
        isMarkdown(second) &&
        second.markdown &&
        isList(third, 'Feature1')
    ) {
        return {
            kind: 'basket',
            intro,
            markdown: second.markdown,
            checklist: third,
        };
    }
    if (sections.length !== 4 || !isMarkdown(third) || !third.markdown) {
        return;
    }
    if (
        slug === 'novosti/koliko-kosta-dostava-povrca-u-zagrebu' &&
        isList(second, 'DataTable') &&
        second.features.every((row) => row.tagline) &&
        isList(fourth, 'Faq1')
    ) {
        return {
            kind: 'price',
            intro,
            prices: second,
            markdown: third.markdown,
            faq: fourth,
        };
    }
    if (
        slug ===
            'novosti/dostava-povrca-u-zagrebu-kako-funkcioniraju-gredice' &&
        isList(second, 'StepList') &&
        fourth.component === 'CtaBand' &&
        fourth.header &&
        !fourth.features?.length
    ) {
        return {
            kind: 'harvest',
            intro,
            steps: second,
            markdown: third.markdown,
            action: fourth,
        };
    }
}
