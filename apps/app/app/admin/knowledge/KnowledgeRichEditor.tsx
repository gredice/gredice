'use client';
import {
    markdownEditorClassNames,
    markdownEditorContentEditableClassName,
} from '@gredice/ui/MarkdownEditor';
import {
    addComposerChild$,
    BoldItalicUnderlineToggles,
    CodeToggle,
    CreateLink,
    codeBlockPlugin,
    headingsPlugin,
    imagePlugin,
    ListsToggle,
    linkDialogPlugin,
    linkPlugin,
    listsPlugin,
    MDXEditor,
    type MDXEditorMethods,
    markdownShortcutPlugin,
    quotePlugin,
    realmPlugin,
    Separator,
    tablePlugin,
    thematicBreakPlugin,
    toolbarPlugin,
} from '@mdxeditor/editor';
import '@mdxeditor/editor/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { richEditorTranslation } from '../richEditorTranslation';
import { BlockContext, KnowledgeBlockTools } from './KnowledgeBlockTools';
import { KnowledgeCodeBlock } from './KnowledgeCodeBlock';
import { databaseBlockPlugin } from './KnowledgeDatabaseBlock';
import styles from './KnowledgeRichEditor.module.css';
import { columnsPlugin } from './knowledgeColumnBlocks';
import { imageSource, type Summary } from './knowledgeModel';

const blocksPlugin = realmPlugin({
    init(realm) {
        realm.pub(addComposerChild$, KnowledgeBlockTools);
    },
});
const translate = richEditorTranslation('Sadržaj stranice');

export function KnowledgeRichEditor({
    value,
    onChange,
    onParseError,
    upload,
    rows,
    focusOnMount,
    people = [],
    createPage,
}: {
    value: string;
    onChange: (value: string) => void;
    onParseError: () => void;
    upload: (file: File) => Promise<string>;
    rows: Summary[];
    focusOnMount: boolean;
    people?: { id: string; name: string; mentionKey?: string }[];
    createPage?: (title: string) => Promise<{ id: string; title: string }>;
}) {
    const [error, setError] = useState('');
    const ref = useRef<MDXEditorMethods>(null);
    const current = useRef(value);
    const failed = useRef(false);
    // Keep source-only constructs intact. The visual editor would turn them
    // into different markup on the first otherwise unrelated keystroke.
    const sourceOnly = useMemo(() => {
        if (!value.includes('<') && !value.includes(']:')) return false;
        const text = value.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
        return /<!--|<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>|^ {0,3}\[[^\]\n]+\]:/im.test(
            text,
        );
    }, [value]);
    useEffect(() => {
        if (sourceOnly) onParseError();
    }, [sourceOnly, onParseError]);
    useEffect(() => {
        if (current.current === value) return;
        current.current = value;
        ref.current?.setMarkdown(value);
    }, [value]);
    const plugins = useMemo(
        () => [
            headingsPlugin(),
            listsPlugin(),
            quotePlugin(),
            tablePlugin(),
            thematicBreakPlugin(),
            codeBlockPlugin({
                codeBlockEditorDescriptors: [
                    {
                        priority: 0,
                        match: () => true,
                        Editor: KnowledgeCodeBlock,
                    },
                ],
            }),
            linkPlugin({
                validateUrl: (url) =>
                    /^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i.test(url) &&
                    !url.includes('\\'),
            }),
            linkDialogPlugin(),
            imagePlugin({
                imageUploadHandler: async (file) => {
                    setError('');
                    try {
                        return await upload(file);
                    } catch (error) {
                        setError(
                            error instanceof Error
                                ? error.message
                                : 'Prijenos nije uspio.',
                        );
                        throw error;
                    }
                },
                disableImageResize: true,
                imagePreviewHandler: async (src) =>
                    imageSource(src) ?? 'data:,',
            }),
            markdownShortcutPlugin(),
            blocksPlugin(),
            columnsPlugin(),
            databaseBlockPlugin(),
            toolbarPlugin({
                toolbarContents: () => (
                    <>
                        <BoldItalicUnderlineToggles
                            options={['Bold', 'Italic']}
                        />
                        <CodeToggle />
                        <CreateLink />
                        <Separator />
                        <ListsToggle />
                    </>
                ),
            }),
        ],
        [upload],
    );
    if (sourceOnly) return null;
    return (
        <BlockContext
            value={{ rows, upload, onError: setError, people, createPage }}
        >
            <MDXEditor
                ref={ref}
                markdown={value}
                autoFocus={
                    focusOnMount
                        ? { defaultSelection: 'rootStart', preventScroll: true }
                        : false
                }
                suppressHtmlProcessing
                className={`${markdownEditorClassNames} ${styles.document} ph-no-capture min-w-0`}
                contentEditableClassName={
                    markdownEditorContentEditableClassName
                }
                placeholder="Pišite, upišite / za blok ili @ za spominjanje…"
                plugins={plugins}
                translation={translate}
                onError={() => {
                    failed.current = true;
                    queueMicrotask(onParseError);
                }}
                onChange={(next, normalizing) => {
                    if (
                        normalizing ||
                        failed.current ||
                        next === current.current
                    )
                        return;
                    current.current = next;
                    onChange(next);
                }}
            />
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
        </BlockContext>
    );
}
