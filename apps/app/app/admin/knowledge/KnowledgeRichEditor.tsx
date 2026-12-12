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
import { BlockContext, KnowledgeBlockTools } from './KnowledgeBlockTools';
import { KnowledgeCodeBlock } from './KnowledgeCodeBlock';
import { databaseBlockPlugin } from './KnowledgeDatabaseBlock';
import styles from './KnowledgeRichEditor.module.css';
import { imageSource, type Summary } from './knowledgeModel';

const blocksPlugin = realmPlugin({
    init(realm) {
        realm.pub(addComposerChild$, KnowledgeBlockTools);
    },
});
const labels: Record<string, string> = {
    'contentArea.editableMarkdown': 'Sadržaj stranice',
    'toolbar.blockTypes.paragraph': 'Tekst',
    'toolbar.blockTypes.heading': 'Naslov {{level}}',
    'toolbar.blockTypes.quote': 'Citat',
    'toolbar.blockTypeSelect.selectBlockTypeTooltip': 'Vrsta bloka',
    'toolbar.blockTypeSelect.placeholder': 'Vrsta bloka',
    'toolbar.link': 'Poveznica',
    'toolbar.image': 'Umetni sliku',
    'toolbar.table': 'Umetni tablicu',
    'toolbar.thematicBreak': 'Umetni razdjelnik',
    'toolbar.bold': 'Podebljano',
    'toolbar.removeBold': 'Ukloni podebljanje',
    'toolbar.italic': 'Kurziv',
    'toolbar.removeItalic': 'Ukloni kurziv',
    'toolbar.inlineCode': 'Kôd',
    'toolbar.removeInlineCode': 'Ukloni oblikovanje kôda',
    'toolbar.bulletedList': 'Popis s oznakama',
    'toolbar.numberedList': 'Numerirani popis',
    'toolbar.checkList': 'Kontrolni popis',
    'dialogControls.cancel': 'Odustani',
    'dialogControls.save': 'Spremi',
    'createLink.urlPlaceholder': 'Zalijepite poveznicu',
    'createLink.text': 'Tekst poveznice',
    'createLink.textTooltip': 'Tekst prikazan umjesto adrese',
    'createLink.title': 'Naslov poveznice',
    'createLink.titleTooltip': 'Naslov pri prelasku pokazivačem',
    'createLink.saveTooltip': 'Spremi poveznicu',
    'createLink.cancelTooltip': 'Odustani',
    'linkPreview.edit': 'Uredi poveznicu',
    'linkPreview.copyToClipboard': 'Kopiraj poveznicu',
    'linkPreview.copied': 'Kopirano',
    'linkPreview.remove': 'Ukloni poveznicu',
    'uploadImage.dialogTitle': 'Dodaj sliku',
    'uploadImage.dialogDescription':
        'Prenesite sliku ili odaberite postojeću sliku iz prostora.',
    'uploadImage.uploadInstructions': 'Prenesite sliku s uređaja',
    'uploadImage.addViaUrlInstructions':
        'Ili zalijepite putanju privatne slike',
    'uploadImage.autoCompletePlaceholder': 'Putanja slike u prostoru',
    'uploadImage.alt': 'Opis slike',
    'uploadImage.title': 'Naslov',
    'uploadImage.uploading': 'Prijenos slike…',
    'uploadImage.uploadError': 'Prijenos slike nije uspio.',
    'imageEditor.deleteImage': 'Ukloni sliku',
    'imageEditor.editImage': 'Uredi sliku',
    'table.deleteTable': 'Izbriši tablicu',
    'table.columnMenu': 'Stupac',
    'table.rowMenu': 'Redak',
    'table.textAlignment': 'Poravnanje teksta',
    'table.alignLeft': 'Lijevo',
    'table.alignCenter': 'Sredina',
    'table.alignRight': 'Desno',
    'table.insertColumnLeft': 'Umetni stupac lijevo',
    'table.insertColumnRight': 'Umetni stupac desno',
    'table.insertRowAbove': 'Umetni redak iznad',
    'table.insertRowBelow': 'Umetni redak ispod',
    'table.deleteColumn': 'Izbriši stupac',
    'table.deleteRow': 'Izbriši redak',
    'toolbar.undo': 'Poništi',
    'toolbar.redo': 'Ponovi',
};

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
                translation={(key, fallback, values) =>
                    (labels[key] ?? fallback).replace(/{{(\w+)}}/g, (_, name) =>
                        String(values?.[name] ?? ''),
                    )
                }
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
