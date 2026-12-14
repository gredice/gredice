import {
    markdownEditorClassNames,
    markdownEditorContentEditableClassName,
} from '@gredice/ui/MarkdownEditor';
import { cx } from '@gredice/ui/utils';
import {
    BlockTypeSelect,
    BoldItalicUnderlineToggles,
    CreateLink,
    headingsPlugin,
    InsertThematicBreak,
    ListsToggle,
    linkDialogPlugin,
    linkPlugin,
    listsPlugin,
    MDXEditor,
    type MDXEditorMethods,
    markdownShortcutPlugin,
    quotePlugin,
    Separator,
    thematicBreakPlugin,
    toolbarPlugin,
    UndoRedo,
} from '@mdxeditor/editor';
import '@mdxeditor/editor/style.css';
import type { Ref } from 'react';
import { richEditorTranslation } from '../../richEditorTranslation';

const translate = richEditorTranslation('Poruka');

export function EmailEditor({
    editorRef,
    message,
    onChange,
    disabled,
}: {
    editorRef: Ref<MDXEditorMethods>;
    message: string;
    onChange: (value: string) => void;
    disabled: boolean;
}) {
    return (
        <MDXEditor
            ref={editorRef}
            readOnly={disabled}
            translation={translate}
            markdown={message}
            onChange={(value, initial) => {
                if (!initial) onChange(value);
            }}
            placeholder="Napišite poruku…"
            className={cx(
                markdownEditorClassNames,
                'min-w-0 [&_[role=toolbar]]:flex-wrap [&_[role=toolbar]]:gap-y-1 [&_[role=toolbar]]:rounded-lg',
            )}
            contentEditableClassName={cx(
                markdownEditorContentEditableClassName,
                'min-h-[clamp(13rem,32dvh,34rem)] [overflow-wrap:anywhere] focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring rounded-lg',
            )}
            plugins={[
                headingsPlugin(),
                listsPlugin(),
                linkPlugin({
                    validateUrl: (url) =>
                        /^(?:https?:\/\/|mailto:)/i.test(url) &&
                        !url.includes('\\'),
                }),
                linkDialogPlugin(),
                quotePlugin(),
                thematicBreakPlugin(),
                markdownShortcutPlugin(),
                toolbarPlugin({
                    toolbarContents: () => (
                        <>
                            <UndoRedo />
                            <Separator />
                            <BlockTypeSelect />
                            <BoldItalicUnderlineToggles />
                            <CreateLink />
                            <Separator />
                            <ListsToggle />
                            <InsertThematicBreak />
                        </>
                    ),
                }),
            ]}
        />
    );
}
