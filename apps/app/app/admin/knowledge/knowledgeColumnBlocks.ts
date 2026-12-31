import { $isHeadingNode } from '@lexical/rich-text';
import {
    addExportVisitor$,
    addImportVisitor$,
    addLexicalNode$,
    createRootEditorSubscription$,
    realmPlugin,
} from '@mdxeditor/editor';
import {
    $createParagraphNode,
    $getNodeByKey,
    $isParagraphNode,
    $isRootNode,
    ElementNode,
    HISTORY_PUSH_TAG,
    type LexicalEditor,
    type LexicalNode,
    type SerializedElementNode,
} from 'lexical';
import {
    columnBreak,
    columnsStart,
    type Quote,
    readColumns,
} from './knowledgeColumns';

export class ColumnsNode extends ElementNode {
    static getType() {
        return 'knowledge-columns';
    }
    static clone(node: ColumnsNode) {
        return new ColumnsNode(node.__key);
    }
    static importJSON(data: SerializedElementNode) {
        return new ColumnsNode().updateFromJSON(data);
    }
    createDOM() {
        const div = document.createElement('div');
        div.dataset.knowledgeColumns = '';
        return div;
    }
    updateDOM() {
        return false;
    }
    isShadowRoot() {
        return true;
    }
}

export class ColumnNode extends ElementNode {
    static getType() {
        return 'knowledge-column';
    }
    static clone(node: ColumnNode) {
        return new ColumnNode(node.__key);
    }
    static importJSON(data: SerializedElementNode) {
        return new ColumnNode().updateFromJSON(data);
    }
    createDOM() {
        const div = document.createElement('div');
        div.dataset.knowledgeColumn = '';
        return div;
    }
    updateDOM() {
        return false;
    }
    isShadowRoot() {
        return true;
    }
}

function unwrap(row: ColumnsNode) {
    for (const child of row.getChildren()) {
        if (child instanceof ColumnNode) {
            for (const block of child.getChildren()) row.insertBefore(block);
        } else row.insertBefore(child);
    }
    row.remove();
}

export const columnsPlugin = realmPlugin({
    init(realm) {
        realm.pub(addLexicalNode$, [ColumnsNode, ColumnNode]);
        // Pasting or deleting a selection across columns can leave partial
        // rows. Keep their blocks in order instead of saving a broken layout.
        realm.pub(createRootEditorSubscription$, (editor) =>
            editor.registerNodeTransform(ColumnsNode, (row) => {
                const columns = row.getChildren();
                if (
                    !$isRootNode(row.getParent()) ||
                    columns.length < 2 ||
                    columns.length > 3 ||
                    columns.some((child) => !(child instanceof ColumnNode))
                )
                    unwrap(row);
            }),
        );
        realm.pub(createRootEditorSubscription$, (editor) =>
            editor.registerNodeTransform(ColumnNode, (column) => {
                if (!(column.getParent() instanceof ColumnsNode)) {
                    for (const block of column.getChildren())
                        column.insertBefore(block);
                    column.remove();
                } else if (column.isEmpty())
                    column.append($createParagraphNode());
            }),
        );
        realm.pub(addImportVisitor$, {
            priority: 10,
            testNode: 'blockquote',
            visitNode({ mdastNode, lexicalParent, actions }) {
                if (
                    mdastNode.type !== 'blockquote' ||
                    !('append' in lexicalParent) ||
                    lexicalParent.getType() !== 'root'
                )
                    return actions.nextVisitor();
                const columns = readColumns(mdastNode);
                if (!columns) return actions.nextVisitor();
                const row = new ColumnsNode();
                lexicalParent.append(row);
                for (const children of columns) {
                    const column = new ColumnNode();
                    row.append(column);
                    actions.visitChildren(
                        { type: 'blockquote', children },
                        column,
                    );
                    if (column.isEmpty()) column.append($createParagraphNode());
                }
            },
        });
        realm.pub(addExportVisitor$, {
            testLexicalNode: (node): node is ColumnsNode =>
                node instanceof ColumnsNode,
            visitLexicalNode({ lexicalNode, mdastParent, actions }) {
                if (!(lexicalNode instanceof ColumnsNode)) return;
                const quote: Quote = { type: 'blockquote', children: [] };
                for (const column of lexicalNode.getChildren()) {
                    quote.children.push({
                        type: 'paragraph',
                        children: [
                            {
                                type: 'text',
                                value: quote.children.length
                                    ? columnBreak
                                    : columnsStart,
                            },
                        ],
                    });
                    actions.visitChildren(column, quote);
                }
                actions.appendToParent(mdastParent, quote);
            },
        });
    },
});

// Take a section through its next peer heading, including subordinate
// headings. Stop before a higher-level section or an existing layout.
function sectionBlocks(first: LexicalNode | null, count: number) {
    const sections: LexicalNode[][] = Array.from({ length: count }, () => []);
    if (!$isHeadingNode(first)) return sections;
    let index = 0;
    for (
        let node: LexicalNode | null = first;
        node;
        node = node.getNextSibling()
    ) {
        if (node instanceof ColumnsNode) break;
        if ($isHeadingNode(node) && node !== first) {
            if (node.getTag() < first.getTag()) break;
            if (node.getTag() === first.getTag() && ++index === count) break;
        }
        if ($isParagraphNode(node) && node.isEmpty() && !node.getNextSibling())
            break;
        sections[index].push(node);
    }
    return sections;
}

export function changeColumns(
    editor: LexicalEditor,
    key: string,
    count: 2 | 3 | 'unwrap',
    mode: 'insert' | 'slash' | 'edit',
) {
    editor.update(
        () => {
            const target = $getNodeByKey(key);
            if (!target) return;
            if (count === 'unwrap') {
                const row =
                    target instanceof ColumnsNode
                        ? target
                        : target.getParent()?.getParent();
                if (!(row instanceof ColumnsNode)) return;
                unwrap(row);
                if (target.isAttached()) target.selectStart();
                return;
            }
            if (!$isRootNode(target.getParent())) return;
            const row = new ColumnsNode();
            const sections = sectionBlocks(
                mode === 'edit' ? target : null,
                count,
            );
            if (mode === 'edit') target.insertBefore(row);
            else if (
                mode === 'slash' &&
                $isParagraphNode(target) &&
                target.isEmpty()
            )
                target.replace(row);
            else target.insertAfter(row);
            for (const section of sections) {
                row.append(
                    new ColumnNode().append(
                        ...(section.length
                            ? section
                            : [$createParagraphNode()]),
                    ),
                );
            }
            if (!row.getNextSibling()) row.insertAfter($createParagraphNode());
            row.selectStart();
        },
        { discrete: true, tag: HISTORY_PUSH_TAG },
    );
}
