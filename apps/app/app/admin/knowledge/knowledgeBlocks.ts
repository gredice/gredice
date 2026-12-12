import { $createHeadingNode, $createQuoteNode } from '@lexical/rich-text';
import {
    $createParagraphNode,
    $getNearestNodeFromDOMNode,
    $getNodeByKey,
    $getRoot,
    $getSelection,
    $isElementNode,
    $isRangeSelection,
    $parseSerializedNode,
    type EditorUpdateOptions,
    HISTORY_PUSH_TAG,
    type LexicalEditor,
    type LexicalNode,
} from 'lexical';

export type Block = {
    key: string;
    type: string;
    first: boolean;
    last: boolean;
    empty: boolean;
};

function block(node: LexicalNode | null): Block | undefined {
    if (node?.getParent()?.getType() !== 'root') return;
    return {
        key: node.getKey(),
        type: node.getType(),
        first: !node.getPreviousSibling(),
        last: !node.getNextSibling(),
        empty: $isElementNode(node) && node.isEmpty(),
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

// Work with the editor's actual top-level nodes. Formatting, nested lists,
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
export function changeBlock(
    editor: LexicalEditor,
    key: string,
    action: BlockAction,
) {
    const source =
        action === 'duplicate'
            ? editor.getEditorState().toJSON().root.children
            : null;
    editor.update(() => {
        const node = $getNodeByKey(key);
        if (!node || !block(node)) return;
        const previous = node.getPreviousSibling();
        const next = node.getNextSibling();
        if (action === 'delete') {
            node.remove();
            const neighbor = next ?? previous;
            if (neighbor) neighbor.selectStart();
            else $getRoot().append($createParagraphNode()).selectStart();
        } else if (source) {
            const copy = $parseSerializedNode(
                structuredClone(source[node.getIndexWithinParent()]),
            );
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
