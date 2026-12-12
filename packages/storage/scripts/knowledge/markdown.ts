import { fromMarkdown } from 'mdast-util-from-markdown';

// Preserve checklist nesting, whitespace and code examples verbatim. Only touch
// destinations parsed as links, images or definitions by CommonMark.
export function rewriteLinks(
    markdown: string,
    href: (url: string) => string | undefined,
    warn: (code: string) => void = () => {},
) {
    const edits: { start: number; end: number; value: string }[] = [];
    const root = fromMarkdown(markdown);
    function walk(node: typeof root | (typeof root.children)[number]) {
        if (node.type === 'html' && !/^<br\s*\/?>$/i.test(node.value))
            warn('raw-html');
        if ('children' in node) node.children.forEach(walk);
        if (!('url' in node)) return;
        const start = node.position?.start.offset;
        const end = node.position?.end.offset;
        if (start === undefined || end === undefined) return;
        const value = href(node.url);
        if (
            !value &&
            node.type === 'image' &&
            /^(https?:)?\/\//i.test(node.url)
        )
            warn('remote-image');
        if (!value || value === node.url) return;
        const raw = markdown.slice(start, end);
        if (raw === `<${node.url}>`) {
            edits.push({ start, end, value: `[${node.url}](${value})` });
            return;
        }
        const offset = raw.indexOf(
            node.url,
            raw.indexOf(node.type === 'definition' ? ']:' : '](') + 2,
        );
        if (offset < 0) {
            warn('escaped-link');
            return;
        }
        edits.push({
            start: start + offset,
            end: start + offset + node.url.length,
            value,
        });
    }
    walk(root);
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
        markdown =
            markdown.slice(0, edit.start) +
            edit.value +
            markdown.slice(edit.end);
    }
    return markdown;
}

export function notionMarkdown(body: string) {
    if (!body.toLowerCase().includes('<aside')) return body;
    const blocks = new Set(
        fromMarkdown(body)
            .children.filter((n) => n.type === 'html')
            .map((n) => n.position?.start.offset),
    );
    return body.replace(
        /^<aside(?: [^>]*)?>\s*([\s\S]*?)\s*<\/aside>[ \t]*$/gim,
        (raw: string, content: string, offset: number) =>
            blocks.has(offset)
                ? content
                      .split('\n')
                      .map((line) => `> ${line}`)
                      .join('\n')
                : raw,
    );
}
