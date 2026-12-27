import type { SectionData } from '@gredice/ui/cms';

export function basketGuideSections(slug: string, sections: SectionData[]) {
    const [intro, comparison, checklist] = sections;
    // Leave new blocks, custom artwork and layout overrides to the CMS renderer.
    if (
        slug !== 'novosti/povrtna-kosarica-ili-vlastita-gredica' ||
        sections.length !== 3 ||
        intro.component !== 'TextBlock' ||
        !intro.header ||
        intro.features?.length ||
        comparison.component !== 'MarkdownBlock' ||
        !comparison.markdown ||
        checklist.component !== 'Feature1' ||
        !checklist.header ||
        !checklist.features?.length ||
        checklist.features.some((item) => !item.header) ||
        [...sections, ...checklist.features].some(
            (item) =>
                item.renderMode ||
                item.renderMaxWidth ||
                item.asset ||
                item.assetUrl ||
                item.assetDarkUrl ||
                item.iconName ||
                item.ctas?.some((cta) => cta.icon || cta.iconName),
        )
    ) {
        return;
    }
    return {
        intro,
        markdown: comparison.markdown,
        checklist,
    };
}
