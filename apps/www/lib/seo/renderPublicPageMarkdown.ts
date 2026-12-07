import type { Element } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toMdast } from 'hast-util-to-mdast';
import { gfmToMarkdown } from 'mdast-util-gfm';
import { toMarkdown } from 'mdast-util-to-markdown';
import { EXIT, SKIP, visit } from 'unist-util-visit';

const omittedElements = new Set([
    'form',
    'nav',
    'noscript',
    'script',
    'style',
    'svg',
    'template',
]);

export function resolvePageLink(value: string, pageUrl: URL) {
    if (!value) return;
    try {
        const url = new URL(value, pageUrl);
        if (['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)) {
            return url;
        }
    } catch {
        // A malformed URL has no useful Markdown destination.
    }
}

export function renderPublicPageMarkdown(html: string, pageUrl: URL) {
    const document = fromHtml(html);
    let main: Element | undefined;
    let title: Element | undefined;
    let canonical = pageUrl;
    let language = 'hr';
    visit(document, 'element', (element) => {
        if (element.tagName === 'main') {
            main = element;
            return EXIT;
        }
        if (element.tagName === 'title' && !title) title = element;
        if (
            element.tagName === 'html' &&
            typeof element.properties.lang === 'string'
        ) {
            language = element.properties.lang;
        }
        if (
            element.tagName === 'link' &&
            Array.isArray(element.properties.rel) &&
            element.properties.rel.includes('canonical') &&
            typeof element.properties.href === 'string'
        ) {
            const url = resolvePageLink(element.properties.href, pageUrl);
            if (url?.origin === pageUrl.origin) canonical = url;
        }
    });
    if (!main) return;

    visit(main, (node, index, parent) => {
        if (!parent || index === undefined) return;
        if (node.type === 'comment') {
            parent.children.splice(index, 1);
            return [SKIP, index];
        }
        if (node.type !== 'element') return;

        const { properties, tagName } = node;
        if (
            omittedElements.has(tagName) ||
            properties.hidden ||
            properties.ariaHidden === 'true' ||
            (tagName === 'img' && !properties.alt)
        ) {
            parent.children.splice(index, 1);
            return [SKIP, index];
        }

        if (tagName === 'a' || tagName === 'img') {
            const property = tagName === 'a' ? 'href' : 'src';
            const value = properties[property];
            const url =
                typeof value === 'string' && resolvePageLink(value, pageUrl);
            if (url) {
                properties[property] = url.href;
            } else {
                // Keep the text of links without a usable destination.
                parent.children.splice(index, 1, ...node.children);
                return [SKIP, index];
            }
        }
    });

    const content = toMdast({ type: 'root', children: [main] });
    if (content.type !== 'root' || content.children.length === 0) return;

    const headingIndex = content.children.findIndex(
        (node) =>
            node.type === 'heading' && node.depth === 1 && node.children.length,
    );
    if (headingIndex > 0) {
        content.children.unshift(...content.children.splice(headingIndex, 1));
    } else if (headingIndex === -1) {
        const titleText = title?.children
            .map((node) => (node.type === 'text' ? node.value : ''))
            .join('')
            .trim();
        if (!titleText) return;
        content.children.unshift({
            type: 'heading',
            depth: 1,
            children: [{ type: 'text', value: titleText }],
        });
    }

    return {
        canonical,
        language,
        body: toMarkdown(content, {
            bullet: '-',
            extensions: [gfmToMarkdown()],
            fences: true,
        }),
    };
}
