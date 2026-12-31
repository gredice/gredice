import {
    addExportVisitor$,
    addImportVisitor$,
    addLexicalNode$,
    realmPlugin,
} from '@mdxeditor/editor';
import {
    $createParagraphNode,
    $getNodeByKey,
    $isRootNode,
    DecoratorNode,
    HISTORY_PUSH_TAG,
    type LexicalEditor,
    type NodeKey,
    type SerializedLexicalNode,
} from 'lexical';
import type { ReactNode } from 'react';
import { InlineDatabase } from './InlineDatabase';
import { ColumnNode } from './knowledgeColumnBlocks';
import {
    databaseLabel,
    databasePin,
    databaseUrl,
    linkedDatabase,
} from './knowledgeDatabaseLink';

// Keep the embed as a single movable, undoable block. Its Markdown is still
// a useful, portable link to the source if opened in another editor.
class KnowledgeDatabaseBlock extends DecoratorNode<ReactNode> {
    constructor(
        public readonly __id = '',
        public __pin?: string,
        key?: NodeKey,
    ) {
        super(key);
    }
    static getType() {
        return 'knowledge-database';
    }
    static clone(node: KnowledgeDatabaseBlock) {
        return new KnowledgeDatabaseBlock(node.__id, node.__pin, node.__key);
    }
    static importJSON(
        data: SerializedLexicalNode & { id?: string; pin?: string },
    ) {
        return new KnowledgeDatabaseBlock(data.id, data.pin);
    }
    exportJSON() {
        return { ...super.exportJSON(), id: this.__id, pin: this.__pin };
    }
    createDOM() {
        const div = document.createElement('div');
        div.className = 'not-prose my-4 min-w-0';
        return div;
    }
    updateDOM() {
        return false;
    }
    isInline() {
        return false;
    }
    decorate(editor: LexicalEditor) {
        const key = this.getKey();
        return (
            <InlineDatabase
                id={this.__id}
                pin={this.__pin}
                pinView={(pin) => {
                    if (!editor.isEditable()) return;
                    editor.update(
                        () => {
                            const node = $getNodeByKey(key);
                            if (node instanceof KnowledgeDatabaseBlock)
                                node.getWritable().__pin = pin;
                        },
                        { discrete: true, tag: HISTORY_PUSH_TAG },
                    );
                }}
            />
        );
    }
}

export const databaseBlockPlugin = realmPlugin({
    init(realm) {
        realm.pub(addLexicalNode$, KnowledgeDatabaseBlock);
        realm.pub(addImportVisitor$, {
            priority: 10,
            testNode: 'paragraph',
            visitNode({ mdastNode, lexicalParent, actions }) {
                if (
                    mdastNode.type !== 'paragraph' ||
                    mdastNode.children.length !== 1 ||
                    !('append' in lexicalParent) ||
                    !(
                        lexicalParent.getType() === 'root' ||
                        lexicalParent instanceof ColumnNode
                    )
                )
                    return actions.nextVisitor();
                const link = mdastNode.children[0];
                if (
                    link.type !== 'link' ||
                    link.title ||
                    link.children.length !== 1 ||
                    link.children[0].type !== 'text' ||
                    link.children[0].value !== databaseLabel
                )
                    return actions.nextVisitor();
                const id = linkedDatabase(link.url);
                if (!id) return actions.nextVisitor();
                lexicalParent.append(
                    new KnowledgeDatabaseBlock(id, databasePin(link.url)),
                );
            },
        });
        realm.pub(addExportVisitor$, {
            testLexicalNode: (node): node is KnowledgeDatabaseBlock =>
                node instanceof KnowledgeDatabaseBlock,
            visitLexicalNode({ lexicalNode, mdastParent, actions }) {
                if (!(lexicalNode instanceof KnowledgeDatabaseBlock)) return;
                actions.appendToParent(mdastParent, {
                    type: 'paragraph',
                    children: [
                        {
                            type: 'link',
                            url: databaseUrl(
                                lexicalNode.__id,
                                lexicalNode.__pin,
                            ),
                            children: [{ type: 'text', value: databaseLabel }],
                        },
                    ],
                });
            },
        });
    },
});

export function insertDatabase(
    editor: LexicalEditor,
    key: string,
    id: string,
    below: boolean,
) {
    editor.update(
        () => {
            const anchor = $getNodeByKey(key);
            const parent = anchor?.getParent();
            if (
                !anchor ||
                !($isRootNode(parent) || parent instanceof ColumnNode)
            )
                return;
            const node = new KnowledgeDatabaseBlock(id);
            if (below || anchor.getTextContentSize()) anchor.insertAfter(node);
            else anchor.replace(node);
            node.insertAfter($createParagraphNode()).selectStart();
        },
        { discrete: true, tag: HISTORY_PUSH_TAG },
    );
}
