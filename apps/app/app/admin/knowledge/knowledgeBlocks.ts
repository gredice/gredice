import { $createHeadingNode, $createQuoteNode } from '@lexical/rich-text';
import {
    $copyNode,
    $createParagraphNode,
    $getNearestNodeFromDOMNode,
    $getNodeByKey,
    $getRoot,
    $getSelection,
    $isElementNode,
    $isRangeSelection,
    type EditorUpdateOptions,
    HISTORY_PUSH_TAG,
    type LexicalEditor,
    type LexicalNode,
} from 'lexical';
import { ColumnNode, ColumnsNode } from './knowledgeColumnBlocks';

export type Block = {
    key: string;
    type: string;
    first: boolean;
    last: boolean;
    empty: boolean;
    inColumn: boolean;
};

function block(node: LexicalNode | null): Block | undefined {
    const parent = node?.getParent();
    const inColumn = parent instanceof ColumnNode;
    if (!node || (!inColumn && parent?.getType() !== 'root')) return;
    return {
        key: node.getKey(),
        type: node.getType(),
        first: !node.getPreviousSibling(),
        last: !node.getNextSibling(),
        empty: $isElementNode(node) && node.isEmpty(),
        inColumn,
    };
}

export function editorBlock(editor: LexicalEditor, target?: Node | null) {
    return editor.read(() => {
        if (target) {
            const node = $getNearestNodeFromDOMNode(target);
            return block(node?.getTopLevelElement() ?? null);
        }
        const selection = $getSelection();
        if ($isRangeSelection(selection))
            return block(selection.anchor.getNode().getTopLevelElement());
        return block($getRoot().getFirstChild());
    });
}

const history: EditorUpdateOptions = { discrete: true, tag: HISTORY_PUSH_TAG };

// Work with the editor's actual block nodes. Formatting, nested lists,
// table cells and links move together and each operation stays undoable.
export function reorderBlock(
    editor: LexicalEditor,
    key: string,
    target: string,
    after: boolean,
) {
    editor.update(() => {
        const node = $getNodeByKey(key);
        const destination = $getNodeByKey(target);
        if (
            !node ||
            !destination ||
            node.is(destination) ||
            (node instanceof ColumnsNode &&
                destination.getParent() instanceof ColumnNode) ||
            !block(node) ||
            !block(destination)
        )
            return;
        if (after) destination.insertAfter(node);
        else destination.insertBefore(node);
        node.selectStart();
    }, history);
}

export type BlockAction = 'up' | 'down' | 'delete' | 'duplicate';
function copyBlock(node: LexicalNode): LexicalNode {
    const copy = $copyNode(node);
    if ($isElementNode(node) && $isElementNode(copy))
        copy.append(...node.getChildren().map(copyBlock));
    return copy;
}

export function changeBlock(
    editor: LexicalEditor,
    key: string,
    action: BlockAction,
) {
    editor.update(() => {
        const node = $getNodeByKey(key);
        if (!node || !block(node)) return;
        const previous = node.getPreviousSibling();
        const next = node.getNextSibling();
        if (action === 'delete') {
            const parent = node.getParent();
            node.remove();
            const neighbor = next ?? previous;
            if (neighbor) neighbor.selectStart();
            else parent?.append($createParagraphNode()).selectStart();
        } else if (action === 'duplicate') {
            const copy = copyBlock(node);
            node.insertAfter(copy);
            copy.selectStart();
        } else {
            if (action === 'up') previous?.insertBefore(node);
            if (action === 'down') next?.insertAfter(node);
            node.selectStart();
        }
    }, history);
}

export type TextType = 'paragraph' | 'h1' | 'h2' | 'h3' | 'quote';
export function prepareBlock(
    editor: LexicalEditor,
    key: string,
    insert: boolean,
    type?: TextType,
) {
    editor.update(() => {
        const node = $getNodeByKey(key);
        if (!node || !block(node)) return;
        if (!insert && !type) {
            node.selectStart();
            return;
        }
        const next =
            !type || type === 'paragraph'
                ? $createParagraphNode()
                : type === 'quote'
                  ? $createQuoteNode()
                  : $createHeadingNode(type);
        if (insert) node.insertAfter(next);
        else if ($isElementNode(node) && node.getType() !== 'list') {
            next.append(...node.getChildren());
            node.replace(next);
        } else return;
        next.selectEnd();
    }, history);
}
