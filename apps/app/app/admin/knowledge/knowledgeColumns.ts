import type { MdastTreeImportOptions } from '@mdxeditor/editor';

type Root = MdastTreeImportOptions['mdastRoot'];
export type Quote = Extract<Root['children'][number], { type: 'blockquote' }>;

export const columnsStart = ':::columns';
export const columnBreak = ':::column';

function marker(node: Quote['children'][number] | undefined) {
    if (
        node?.type === 'paragraph' &&
        node.children.length === 1 &&
        node.children[0].type === 'text'
    )
        return node.children[0].value;
}

// A plain Markdown quote bounds the layout, even with no content in the
// last column. Only standalone markers in a top-level quote are special.
// Keep the original nodes and offsets for task checkboxes in the preview.
export function readColumns(quote: Quote) {
    if (marker(quote.children[0]) !== columnsStart) return;
    const columns: Quote['children'][] = [[]];
    for (const block of quote.children.slice(1)) {
        if (marker(block) === columnBreak) columns.push([]);
        else columns[columns.length - 1].push(block);
    }
    if (columns.length === 2 || columns.length === 3) return columns;
}

export function remarkColumns() {
    return (root: Root) => {
        for (const quote of root.children) {
            if (quote.type !== 'blockquote') continue;
            const columns = readColumns(quote);
            if (!columns) continue;
            quote.data = {
                hName: 'div',
                hProperties: { 'data-knowledge-columns': '' },
            };
            quote.children = columns.map((children) => ({
                type: 'blockquote',
                data: {
                    hName: 'div',
                    hProperties: { 'data-knowledge-column': '' },
                },
                children,
            }));
        }
    };
}
