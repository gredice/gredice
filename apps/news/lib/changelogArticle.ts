import type { SectionData } from '@gredice/ui/cms';

type Article = {
    title: string;
    metaImageUrl?: string | null;
    excerpt?: string | null;
};

export function changelogArticle(entry: Article, sections: SectionData[]) {
    if (!sections.length) {
        return { intro: undefined, lead: entry.excerpt, markdown: undefined };
    }
    const [first, second] = sections;
    const intro = first?.component === 'MediaBlock' ? first : undefined;
    const body = intro ? second : first;

    // Fold only the repeated editorial cover into the header. Preserve custom
    // sections, alternate artwork and layout overrides in the CMS renderer.
    if (
        sections.length !== (intro ? 2 : 1) ||
        body?.component !== 'MarkdownBlock' ||
        !body.markdown?.trim() ||
        sections.some(
            (section) => section.renderMode || section.renderMaxWidth,
        ) ||
        (intro &&
            (intro.header !== entry.title ||
                !intro.assetUrl ||
                intro.assetUrl !== entry.metaImageUrl ||
                intro.assetDarkUrl ||
                intro.asset ||
                intro.ctas?.length ||
                typeof intro.description !== 'string'))
    ) {
        return;
    }

    const markdown = body.markdown.trim();
    const lead = intro?.description || entry.excerpt;
    return {
        intro,
        lead:
            typeof lead === 'string' && !markdown.startsWith(lead)
                ? lead
                : undefined,
        markdown,
    };
}
