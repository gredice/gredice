import {
    type CodeBlockEditorProps,
    useCodeBlockEditorContext,
} from '@mdxeditor/editor';
import { useEffect, useRef } from 'react';

export function KnowledgeCodeBlock({
    code,
    language,
    focusEmitter,
}: CodeBlockEditorProps) {
    const { setCode, setLanguage } = useCodeBlockEditorContext();
    const input = useRef<HTMLTextAreaElement>(null);
    useEffect(
        () => focusEmitter.subscribe(() => input.current?.focus()),
        [focusEmitter],
    );
    return (
        <div
            className="not-prose my-2 rounded-md border bg-muted/50 p-2"
            contentEditable={false}
        >
            <input
                className="w-full bg-transparent px-1 text-xs text-muted-foreground"
                aria-label="Programski jezik"
                placeholder="Programski jezik"
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
            />
            <textarea
                className="block min-h-20 w-full bg-transparent p-1 font-mono text-sm"
                aria-label="Kôd"
                rows={Math.min(24, code.split('\n').length)}
                ref={input}
                spellCheck={false}
                value={code}
                onChange={(event) => setCode(event.target.value)}
            />
        </div>
    );
}
