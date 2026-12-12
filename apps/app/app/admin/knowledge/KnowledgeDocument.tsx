'use client';
import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { restoreKnowledge, saveKnowledge, trashKnowledge } from './actions';
import { KnowledgeEditor } from './KnowledgeEditor';
import { KnowledgeMarkdown } from './KnowledgeMarkdown';
import { KnowledgeProperties } from './KnowledgeProperties';
import {
    documentDraft,
    kindLabels,
    knowledgeLink,
    type Summary,
    uploadFile,
} from './knowledgeModel';

type HistoryEntry = {
    version: number;
    action: string;
    createdAt: Date;
    author: string | null;
};
export function KnowledgeDocument({
    initial,
    history,
    rows,
    files,
    canEdit,
    editing,
    base,
}: {
    initial: KnowledgeItem;
    history: HistoryEntry[];
    rows: Summary[];
    files: KnowledgeAttachment[];
    canEdit: boolean;
    editing: boolean;
    base: '/knowledge' | '/admin/knowledge';
}) {
    const router = useRouter();
    const [item, setItem] = useState(initial);
    const [draft, setDraft] = useState(() => documentDraft(initial));
    const [edit, setEdit] = useState(
        editing && canEdit && initial.kind !== 'archive' && !initial.trashedAt,
    );
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const [confirm, setConfirm] = useState<number | 'trash' | null>(null);
    const saving = useRef(false);
    const latest = useRef(draft);
    const uploads = useRef(0);
    const [uploading, setUploading] = useState(false);
    const upload = useCallback(
        async (file: File) => {
            uploads.current++;
            setUploading(true);
            try {
                return await uploadFile(initial.sectionId, file);
            } finally {
                uploads.current--;
                setUploading(uploads.current > 0);
            }
        },
        [initial.sectionId],
    );
    function insert(name: string, url: string, image = false) {
        // Uploads can finish after further edits or an autosave.
        update({
            body: [latest.current.body, knowledgeLink(name, url, image)]
                .filter(Boolean)
                .join('\n\n'),
        });
    }

    function update(changes: Partial<KnowledgeSave>) {
        latest.current = { ...latest.current, ...changes };
        setDraft(latest.current);
        setDirty(true);
        setError('');
    }
    async function perform(
        action: 'save' | 'duplicate' | 'trash' | 'restore',
        finish = false,
        revision?: number,
    ) {
        if (saving.current) return;
        saving.current = true;
        setBusy(true);
        setError('');
        setNote('');
        const snapshot = latest.current;
        try {
            const result =
                action === 'trash'
                    ? await trashKnowledge(item.id, item.version)
                    : action === 'restore'
                      ? await restoreKnowledge(item.id, item.version, revision)
                      : action === 'duplicate'
                        ? await saveKnowledge({
                              ...documentDraft(item),
                              id: undefined,
                              version: undefined,
                              kind: 'page',
                              title: `Kopija · ${item.title}`.slice(0, 512),
                          })
                        : await saveKnowledge(snapshot);
            if (!result.ok) {
                setError(result.error);
                return;
            }
            if (action === 'duplicate') {
                router.push(`${base}/${result.item.id}?edit=1`);
                return;
            }
            if (action === 'trash') {
                router.push(`${base}?section=${item.sectionId}&view=trash`);
                return;
            }
            const changed = snapshot !== latest.current;
            latest.current = changed
                ? { ...latest.current, version: result.item.version }
                : documentDraft(result.item);
            setDraft(latest.current);
            setItem(result.item);
            setDirty(changed);
            if (!changed && finish && !uploads.current) {
                setEdit(false);
                router.replace(`${base}/${item.id}`);
            }
            if (action === 'restore') setNote('Verzija je vraćena.');
        } catch {
            setError(
                'Spremanje nije uspjelo. Provjerite vezu i pokušajte ponovno.',
            );
        } finally {
            saving.current = false;
            setBusy(false);
            setConfirm(null);
        }
    }
    useEffect(() => {
        if (!edit || !dirty || busy || error || !draft.title.trim()) return;
        const timer = window.setTimeout(() => void perform('save'), 1500);
        return () => window.clearTimeout(timer);
    });
    useEffect(() => {
        if (!dirty && !busy && !uploading) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        const guard = (event: MouseEvent | SubmitEvent) => {
            // Creation navigates with router.push, so prompt before the new page is saved.
            const selector =
                event.type === 'submit'
                    ? 'form[data-knowledge-create]'
                    : 'a[href]';
            if (
                event.target instanceof Element &&
                event.target.closest(selector) &&
                !window.confirm(
                    'Promjene još nisu spremljene. Želite li napustiti stranicu?',
                )
            ) {
                event.preventDefault();
                event.stopPropagation();
            }
        };
        window.addEventListener('beforeunload', warn);
        document.addEventListener('click', guard, true);
        document.addEventListener('submit', guard, true);
        return () => {
            window.removeEventListener('beforeunload', warn);
            document.removeEventListener('click', guard, true);
            document.removeEventListener('submit', guard, true);
        };
    }, [dirty, busy, uploading]);
    const archived = item.kind === 'archive';
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground" role="status">
                    {kindLabels[item.kind]} · v{item.version} ·{' '}
                    {uploading
                        ? 'Prijenos datoteke…'
                        : busy
                          ? 'Spremanje…'
                          : dirty
                            ? 'Nespremljene promjene'
                            : item.updatedAt.toLocaleString('hr-HR', {
                                  timeZone: 'Europe/Zagreb',
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                              })}
                </span>
                <div className="flex flex-wrap gap-2">
                    {item.trashedAt ? (
                        <Button
                            disabled={busy}
                            onClick={() => perform('restore', true)}
                        >
                            Vrati iz smeća
                        </Button>
                    ) : edit ? (
                        <Button
                            disabled={busy || uploading || !draft.title.trim()}
                            onClick={() => {
                                if (dirty) void perform('save', true);
                                else {
                                    setEdit(false);
                                    router.replace(`${base}/${item.id}`);
                                }
                            }}
                        >
                            {dirty ? 'Spremi' : 'Završi uređivanje'}
                        </Button>
                    ) : (
                        <>
                            {item.kind === 'page' && canEdit && (
                                <Button
                                    variant="outlined"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => perform('duplicate')}
                                >
                                    Dupliciraj
                                </Button>
                            )}
                            <Button
                                variant="outlined"
                                size="sm"
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(
                                            item.body,
                                        );
                                        setNote('Tekst je kopiran.');
                                    } catch {
                                        setError('Kopiranje nije uspjelo.');
                                    }
                                }}
                            >
                                Kopiraj tekst
                            </Button>
                            {canEdit && !archived && (
                                <Button
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => {
                                        setConfirm(null);
                                        setEdit(true);
                                    }}
                                >
                                    Uredi
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </div>
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            {note && (
                <p role="status" className="text-sm">
                    {note}
                </p>
            )}
            {edit ? (
                <KnowledgeEditor
                    draft={draft}
                    files={files}
                    rows={rows}
                    update={update}
                    insert={insert}
                    upload={upload}
                    uploading={uploading}
                />
            ) : (
                <>
                    <h2 className="break-words text-xl font-semibold [overflow-wrap:anywhere]">
                        {item.title}
                    </h2>
                    {item.tags.length > 0 && (
                        <p className="break-words text-sm text-muted-foreground">
                            {item.tags.join(' · ')}
                        </p>
                    )}
                    {item.body && (
                        <KnowledgeMarkdown
                            body={item.body}
                            onCheck={
                                canEdit && !archived && !item.trashedAt && !busy
                                    ? (body) => {
                                          latest.current = {
                                              ...documentDraft(item),
                                              body,
                                          };
                                          void perform('save');
                                      }
                                    : undefined
                            }
                        />
                    )}
                    <KnowledgeProperties item={item} />
                    {base === '/admin/knowledge' &&
                        (item.kind === 'project' || item.kind === 'social') && (
                            <Button
                                variant="outlined"
                                href={
                                    item.kind === 'project'
                                        ? KnownPages.Projects
                                        : KnownPages.SocialPlanner
                                }
                            >
                                {item.kind === 'project'
                                    ? 'Otvori projekte'
                                    : 'Otvori planer'}
                            </Button>
                        )}
                    {canEdit && !archived && !item.trashedAt && (
                        <>
                            <details>
                                <summary className="cursor-pointer text-sm font-medium">
                                    Povijest izmjena · {history.length}
                                </summary>
                                <ul className="divide-y">
                                    {history.map((h) => (
                                        <li
                                            key={h.version}
                                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                                        >
                                            <span>
                                                v{h.version} ·{' '}
                                                {h.createdAt.toLocaleString(
                                                    'hr-HR',
                                                    {
                                                        timeZone:
                                                            'Europe/Zagreb',
                                                    },
                                                )}{' '}
                                                {h.author && `· ${h.author}`}
                                            </span>
                                            {h.version !== item.version && (
                                                <Button
                                                    variant="outlined"
                                                    size="sm"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        setConfirm(h.version)
                                                    }
                                                >
                                                    Vrati verziju
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </details>
                            <Button
                                variant="plain"
                                size="sm"
                                disabled={busy}
                                onClick={() => setConfirm('trash')}
                            >
                                Premjesti u smeće
                            </Button>
                            {confirm !== null && (
                                <div className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
                                    {confirm === 'trash'
                                        ? 'Premjestiti zapis u smeće?'
                                        : `Vratiti verziju ${confirm}? Trenutačna verzija ostaje u povijesti.`}
                                    <Button
                                        disabled={busy}
                                        onClick={() =>
                                            confirm === 'trash'
                                                ? perform('trash')
                                                : perform(
                                                      'restore',
                                                      true,
                                                      confirm,
                                                  )
                                        }
                                    >
                                        Potvrdi
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        disabled={busy}
                                        onClick={() => setConfirm(null)}
                                    >
                                        Odustani
                                    </Button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    );
}
