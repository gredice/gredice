import type { KnowledgeSave } from '@gredice/storage/knowledge';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useEffect, useRef, useState } from 'react';
import { KnowledgeEditor } from '../app/admin/knowledge/KnowledgeEditor';
import {
    flushKnowledgeDrafts,
    registerKnowledgeDraft,
    saveBeforeLink,
} from '../app/admin/knowledge/knowledgeDrafts';

export function KnowledgeDraftHarness({
    save,
}: {
    save: (title: string) => Promise<boolean>;
}) {
    const [draft, setDraft] = useState<KnowledgeSave>({
        sectionId: 'test',
        kind: 'page',
        title: '',
        body: '',
        fields: {},
        tags: [],
        parentId: null,
        position: 0,
    });
    const [dirty, setDirty] = useState(false);
    const [result, setResult] = useState('');
    const [comment, setComment] = useState(false);
    const editor = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!dirty || !editor.current) return;
        const remove = registerKnowledgeDraft(editor.current, async () => {
            const saved = await save(draft.title);
            if (saved) setDirty(false);
            else setResult('Greška');
            return saved;
        });
        window.addEventListener('click', saveBeforeLink, true);
        return () => {
            remove();
            window.removeEventListener('click', saveBeforeLink, true);
        };
    }, [dirty, save, draft.title]);
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'knowledge-draft',
                back() {},
                forward() {},
                refresh() {},
                replace() {},
                push() {},
                prefetch: async () => {},
            }}
        >
            <div ref={editor} data-knowledge-draft={dirty ? 'test' : undefined}>
                <KnowledgeEditor
                    draft={draft}
                    newBody=""
                    rows={[]}
                    files={[]}
                    people={[]}
                    update={(fields) => {
                        setDraft((current) => ({ ...current, ...fields }));
                        setDirty(true);
                    }}
                    insert={() => {}}
                    upload={async () => ''}
                    uploading={false}
                    properties={null}
                    focusOnMount={false}
                />
            </div>
            <a
                href="/knowledge/next"
                onClick={(event) => {
                    event.preventDefault();
                    setResult('Otvoreno');
                }}
            >
                Druga stranica
            </a>
            <button
                type="button"
                onClick={() => setComment(!comment)}
                data-comment-draft={comment ? 'yes' : undefined}
            >
                Komentar
            </button>
            <button
                type="button"
                onClick={async () =>
                    setResult(
                        (await flushKnowledgeDrafts())
                            ? 'Nastavak'
                            : 'Blokirano',
                    )
                }
            >
                Dalje
            </button>
            <output>{result}</output>
        </AppRouterContext.Provider>
    );
}
