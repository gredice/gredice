'use client';
import type {
    KnowledgeAttachment,
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import {
    Copy,
    Delete,
    Duplicate,
    Eye,
    History,
    Link,
    MoreHorizontal,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import {
    loadLatestKnowledge,
    restoreKnowledge,
    saveKnowledge,
    trashKnowledge,
} from './actions';
import { copyKnowledgeLink } from './copyKnowledgeLink';
import type { RelationRow } from './DatabaseCell';
import { KnowledgeEditor } from './KnowledgeEditor';
import { KnowledgeMarkdown } from './KnowledgeMarkdown';
import { KnowledgePageStyle } from './KnowledgePageStyle';
import { KnowledgeProperties } from './KnowledgeProperties';
import {
    hasKnowledgeDraft,
    registerKnowledgeDraft,
    saveBeforeLink,
} from './knowledgeDrafts';
import { useKnowledgePeople } from './knowledgeHooks';
import {
    type MergeChoices,
    mergeKnowledge,
    mergeLabels,
} from './knowledgeMerge';
import {
    documentDraft,
    kindLabels,
    knowledgeLink,
    type Summary,
    uploadFile,
} from './knowledgeModel';
import { RecordProperties } from './RecordProperties';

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
    databaseColumns,
    relationRows,
    base,
    peek = false,
    onClosePeek,
}: {
    initial: KnowledgeItem;
    history: HistoryEntry[];
    rows: Summary[];
    files: KnowledgeAttachment[];
    canEdit: boolean;
    editing: boolean;
    databaseColumns?: KnowledgeColumn[];
    relationRows?: RelationRow[];
    peek?: boolean;
    onClosePeek?: () => void;
    base: '/knowledge' | '/admin/knowledge';
}) {
    const router = useRouter();
    const people = useKnowledgePeople();
    const root = useRef<HTMLDivElement>(null);
    const [showHistory, setShowHistory] = useState(false);
    const [item, setItem] = useState(initial);
    const [newBody] = useState(
        initial.version === 0 ? initial.body : undefined,
    );
    const [draft, setDraft] = useState(() => documentDraft(initial));
    const [preview, setPreview] = useState(false);
    const editable = canEdit && !item.trashedAt;
    const edit = editable && !preview;
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [error, setError] = useState('');
    const [remote, setRemote] = useState<KnowledgeItem>();
    const [decisions, setDecisions] = useState<{
        version: number;
        choices: MergeChoices;
    }>();
    const [prepared, setPrepared] = useState(false);
    const incoming =
        remote && remote.version > initial.version ? remote : initial;
    const choices: MergeChoices =
        decisions?.version === incoming.version ? decisions.choices : {};
    const review =
        dirty && !busy && incoming.version > item.version
            ? mergeKnowledge(item, draft, incoming, choices)
            : undefined;
    const [note, setNote] = useState('');
    const [confirm, setConfirm] = useState<number | 'trash' | null>(null);
    const saving = useRef<Promise<boolean> | null>(null);
    const latest = useRef(draft);
    const uploads = useRef(0);
    const [uploading, setUploading] = useState(false);
    // A view change or a property edit outside this editor can advance the record.
    // Keep unsaved work on its original version so the server can detect conflicts.
    useEffect(() => {
        if (dirty || busy || uploading || initial.version <= item.version)
            return;
        latest.current = documentDraft(initial);
        setDraft(latest.current);
        setItem(initial);
        setConfirm(null);
    }, [dirty, busy, uploading, initial, item.version]);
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
        const next = latest.current;
        setDirty(
            item.version > 0 ||
                !!saving.current ||
                !!next.title.trim() ||
                next.body.trim() !== item.body.trim() ||
                !!next.fields.icon ||
                !!next.fields.cover ||
                !!next.fields.linkedDatabaseId ||
                !!next.tags.length,
        );
        setDecisions(undefined);
        setConfirm(null);
        setError('');
    }
    const fresh = item.version === 0;
    const valid = fresh ? dirty : !!draft.title.trim();
    function perform(
        action: 'save' | 'duplicate' | 'trash' | 'restore',
        finish = false,
        revision?: number,
    ): Promise<boolean> {
        if (saving.current) return saving.current;
        if (
            (action === 'trash' || (action === 'duplicate' && !peek)) &&
            hasKnowledgeDraft()
        ) {
            setNote('Najprije spremite promjene i dovršite komentar.');
            return Promise.resolve(false);
        }
        if (action === 'save' && (!editable || review || uploads.current))
            return Promise.resolve(false);
        saving.current = mutate(action, finish, revision).finally(() => {
            saving.current = null;
        });
        return saving.current;
    }
    async function mutate(
        action: 'save' | 'duplicate' | 'trash' | 'restore',
        finish = false,
        revision?: number,
    ) {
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
                        : await saveKnowledge(
                              fresh
                                  ? {
                                        ...snapshot,
                                        id: undefined,
                                        version: undefined,
                                        createId: item.id,
                                        title:
                                            snapshot.title.trim() ||
                                            'Bez naslova',
                                    }
                                  : snapshot,
                          );
            if (!result.ok) {
                setError(result.error);
                if (action === 'save') {
                    const newer = await loadLatestKnowledge(item.id);
                    if (
                        newer &&
                        newer.sectionId === item.sectionId &&
                        newer.kind === item.kind &&
                        newer.version > item.version
                    ) {
                        setRemote(newer);
                        setPreview(false);
                        setDraft(latest.current);
                        setDirty(true);
                    }
                }
                return false;
            }
            if (action === 'duplicate') {
                if (peek) setNote('Kopija je izrađena.');
                else router.push(`${base}/${result.item.id}?edit=1`);
                return false;
            }
            if (action === 'trash') {
                if (peek) onClosePeek?.();
                else
                    router.push(`${base}?section=${item.sectionId}&view=trash`);
                return false;
            }
            const changed = snapshot !== latest.current;
            latest.current = changed
                ? {
                      ...latest.current,
                      version: result.item.version,
                      title:
                          fresh && !latest.current.title.trim()
                              ? result.item.title
                              : latest.current.title,
                  }
                : documentDraft(result.item);
            setDraft(latest.current);
            setItem(result.item);
            setDirty(changed);
            setPrepared(false);
            setDecisions(undefined);
            setRemote(undefined);
            if (fresh && location.pathname === `${base}/${item.id}`)
                window.history.replaceState(null, '', location.pathname);
            if (!changed && finish && !uploads.current) setPreview(true);
            if (action === 'restore') setNote('Verzija je vraćena.');
            return !changed && !uploads.current;
        } catch {
            setError(
                'Spremanje nije uspjelo. Provjerite vezu i pokušajte ponovno.',
            );
            return false;
        } finally {
            setBusy(false);
            setConfirm(null);
        }
    }
    useEffect(() => {
        if (
            !edit ||
            !dirty ||
            busy ||
            error ||
            review ||
            prepared ||
            uploading ||
            !valid
        )
            return;
        const timer = window.setTimeout(() => void perform('save'), 1000);
        return () => window.clearTimeout(timer);
    });
    useEffect(() => {
        if (!root.current || (!dirty && !busy && !uploading)) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        const remove = registerKnowledgeDraft(root.current, async () => {
            if (review || prepared || uploads.current) return false;
            if (saving.current) return saving.current;
            if (busy || !dirty) return false;
            if (!valid) {
                setError('Unesite naslov stranice.');
                return false;
            }
            return perform('save');
        });
        const guard = (event: MouseEvent) => saveBeforeLink(event);
        window.addEventListener('beforeunload', warn);
        // Flush before the comment prompt on document, even when the
        // comment was drafted first. Only the replay can ask to leave.
        window.addEventListener('click', guard, true);
        return () => {
            remove();
            window.removeEventListener('beforeunload', warn);
            window.removeEventListener('click', guard, true);
        };
    });
    function prepareMerge() {
        if (!review?.ready || busy || uploading) return;
        // Hold autosave until the user can read the entire combined document.
        latest.current = review.candidate;
        setDraft(review.candidate);
        setItem(incoming);
        setPrepared(true);
        setDecisions(undefined);
        setPreview(false);
        setError('');
        setNote('');
    }
    function discardDraft() {
        if (
            saving.current ||
            uploads.current ||
            !window.confirm('Odbaciti nespremljene promjene na ovoj stranici?')
        )
            return;
        const saved = incoming.version > item.version ? incoming : item;
        latest.current = documentDraft(saved);
        setItem(saved);
        setDraft(latest.current);
        setDirty(false);
        setRemote(undefined);
        setDecisions(undefined);
        setPrepared(false);
        setConfirm(null);
        setError('');
        setNote('');
    }
    const blocked = dirty || busy || uploading;
    async function copyPage() {
        setNote(
            (await copyKnowledgeLink(item.id))
                ? 'Poveznica je kopirana. Pristup ostaje isti.'
                : 'Kopiranje nije uspjelo.',
        );
    }
    const compactStyle = !draft.fields.cover && !draft.fields.icon;
    const pageStyle = (
        <KnowledgePageStyle
            fields={draft.fields}
            files={files}
            upload={upload}
            update={
                edit
                    ? (changes) =>
                          update({
                              fields: {
                                  ...latest.current.fields,
                                  ...changes,
                              },
                          })
                    : undefined
            }
        />
    );
    const properties =
        item.kind === 'archive' ? (
            item.fields.properties && (
                <RecordProperties
                    draft={draft}
                    columns={databaseColumns ?? []}
                    relationRows={relationRows ?? []}
                    canEdit={edit}
                    update={update}
                />
            )
        ) : (
            <KnowledgeProperties item={item} />
        );
    useEffect(() => {
        const save = (event: KeyboardEvent) => {
            if (
                !root.current?.contains(document.activeElement) ||
                !(event.metaKey || event.ctrlKey) ||
                event.defaultPrevented ||
                event.isComposing
            )
                return;
            if (event.altKey && event.code === 'KeyC' && !fresh) {
                event.preventDefault();
                void copyPage();
                return;
            }
            if (!edit || event.key.toLowerCase() !== 's') return;
            event.preventDefault();
            if (dirty && !busy && !uploading && valid) void perform('save');
        };
        document.addEventListener('keydown', save);
        return () => document.removeEventListener('keydown', save);
    });
    return (
        <div
            ref={root}
            className="group/document min-w-0 space-y-3"
            data-knowledge-draft={blocked ? item.id : undefined}
            data-knowledge-wide={draft.fields.fullWidth || undefined}
        >
            <div className="flex flex-wrap items-center justify-end gap-1">
                {compactStyle && pageStyle}
                <span
                    className="mr-auto text-xs text-muted-foreground"
                    role="status"
                    title={
                        fresh
                            ? undefined
                            : item.updatedAt.toLocaleString('hr-HR', {
                                  timeZone: 'Europe/Zagreb',
                              })
                    }
                >
                    {uploading
                        ? 'Prijenos datoteke…'
                        : busy
                          ? 'Spremanje…'
                          : dirty
                            ? 'Nespremljene promjene'
                            : item.trashedAt
                              ? 'U smeću'
                              : null}
                </span>
                {item.trashedAt && canEdit ? (
                    <Button
                        disabled={busy}
                        onClick={() => perform('restore', true)}
                    >
                        Vrati iz smeća
                    </Button>
                ) : (
                    <>
                        {dirty && (error || review || prepared || !valid) && (
                            <Button
                                size="sm"
                                variant="plain"
                                disabled={busy || uploading}
                                onClick={discardDraft}
                            >
                                Odbaci nacrt
                            </Button>
                        )}
                        {edit && dirty && (
                            <Button
                                size="sm"
                                disabled={
                                    busy || uploading || !!review || !valid
                                }
                                onClick={() => perform('save')}
                            >
                                {prepared
                                    ? 'Spremi usklađene promjene'
                                    : 'Spremi'}
                            </Button>
                        )}
                        {editable && preview && (
                            <Button
                                variant="plain"
                                size="sm"
                                disabled={busy || uploading}
                                onClick={() => {
                                    setConfirm(null);
                                    setPreview(false);
                                }}
                            >
                                Uredi
                            </Button>
                        )}
                        {!fresh && (
                            <DropdownMenu>
                                <DropdownMenuTrigger
                                    aria-label="Radnje stranice"
                                    className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                                >
                                    <MoreHorizontal className="size-4" />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    className="ph-no-capture"
                                >
                                    <div className="px-2 py-1 text-xs text-muted-foreground">
                                        {item.kind === 'archive' &&
                                        item.fields.properties
                                            ? 'Zapis'
                                            : kindLabels[item.kind]}{' '}
                                        · v{item.version} ·{' '}
                                        {item.updatedAt.toLocaleDateString(
                                            'hr-HR',
                                            { timeZone: 'Europe/Zagreb' },
                                        )}
                                    </div>
                                    {edit && (
                                        <DropdownMenuItem
                                            disabled={
                                                busy ||
                                                uploading ||
                                                !!review ||
                                                prepared ||
                                                !valid
                                            }
                                            onSelect={() => {
                                                setConfirm(null);
                                                if (dirty)
                                                    void perform('save', true);
                                                else setPreview(true);
                                            }}
                                        >
                                            <Eye className="size-4" /> Pregled
                                        </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem
                                        aria-keyshortcuts="Control+Alt+C Meta+Alt+C"
                                        onSelect={() => void copyPage()}
                                    >
                                        <Link className="size-4" /> Kopiraj
                                        poveznicu
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={async () => {
                                            try {
                                                await navigator.clipboard.writeText(
                                                    draft.body,
                                                );
                                                setNote('Tekst je kopiran.');
                                            } catch {
                                                setNote(
                                                    'Kopiranje nije uspjelo.',
                                                );
                                            }
                                        }}
                                    >
                                        <Copy className="size-4" /> Kopiraj
                                        tekst
                                    </DropdownMenuItem>
                                    {editable && (
                                        <>
                                            <DropdownMenuItem
                                                onClick={() => {
                                                    setShowHistory(
                                                        !showHistory,
                                                    );
                                                    setConfirm(null);
                                                }}
                                            >
                                                <History className="size-4" />{' '}
                                                Povijest izmjena ·{' '}
                                                {history.length}
                                            </DropdownMenuItem>
                                            {item.kind === 'page' && (
                                                <DropdownMenuItem
                                                    disabled={blocked}
                                                    onClick={() =>
                                                        perform('duplicate')
                                                    }
                                                >
                                                    <Duplicate className="size-4" />{' '}
                                                    Dupliciraj stranicu
                                                </DropdownMenuItem>
                                            )}
                                            <DropdownMenuItem
                                                disabled={blocked}
                                                onClick={() =>
                                                    setConfirm('trash')
                                                }
                                            >
                                                <Delete className="size-4" />{' '}
                                                Premjesti u smeće
                                            </DropdownMenuItem>
                                        </>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </>
                )}
            </div>
            {editable && showHistory && (
                <details
                    open
                    className="max-h-60 overflow-y-auto rounded-lg bg-muted/40 p-3"
                >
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
                                    {h.createdAt.toLocaleString('hr-HR', {
                                        timeZone: 'Europe/Zagreb',
                                    })}{' '}
                                    {h.author && `· ${h.author}`}
                                </span>
                                {h.version !== item.version && (
                                    <Button
                                        variant="outlined"
                                        size="sm"
                                        disabled={blocked}
                                        onClick={() => setConfirm(h.version)}
                                    >
                                        Vrati verziju
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {confirm !== null && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
                    {confirm === 'trash'
                        ? 'Premjestiti zapis u smeće?'
                        : `Vratiti verziju ${confirm}? Trenutačna verzija ostaje u povijesti.`}
                    <Button
                        disabled={blocked}
                        onClick={() =>
                            confirm === 'trash'
                                ? perform('trash')
                                : perform('restore', true, confirm)
                        }
                    >
                        Potvrdi
                    </Button>
                    <Button
                        variant="outlined"
                        disabled={blocked}
                        onClick={() => setConfirm(null)}
                    >
                        Odustani
                    </Button>
                </div>
            )}
            {review && (
                <section
                    aria-label="Usklađivanje promjena"
                    className="space-y-3 rounded-lg border border-amber-400/50 bg-amber-50/50 p-4 text-sm dark:bg-amber-950/15"
                >
                    <h3 className="font-semibold" role="alert">
                        Dostupna je novija verzija stranice
                    </h3>
                    <p>
                        Automatsko spremanje je zaustavljeno.{' '}
                        {review.conflicts.length
                            ? 'Usporedite verzije i odaberite koji dio želite zadržati. Nacrt možete urediti i u nastavku.'
                            : 'Promjene se mogu spojiti bez preklapanja.'}
                    </p>
                    <div className="grid gap-3 @2xl/wiki:grid-cols-2">
                        {[draft, incoming].map((snapshot, index) => (
                            <div
                                key={index === 0 ? 'mine' : 'latest'}
                                className="min-w-0 space-y-1"
                            >
                                <p className="font-medium">
                                    {index === 0
                                        ? 'Vaš nacrt'
                                        : 'Spremljena verzija'}{' '}
                                    · v{snapshot.version}
                                </p>
                                <div className="max-h-56 space-y-1 overflow-auto rounded-md border bg-background p-3 [overflow-wrap:anywhere]">
                                    <p className="font-semibold">
                                        {snapshot.title || 'Bez naslova'}
                                    </p>
                                    <pre className="whitespace-pre-wrap font-sans">
                                        {snapshot.body || '—'}
                                    </pre>
                                    <p className="text-xs text-muted-foreground">
                                        Oznake ·{' '}
                                        {snapshot.tags.join(', ') || '—'}
                                    </p>
                                    {review.showLocation && (
                                        <p className="text-xs">
                                            Položaj ·{' '}
                                            {rows.find(
                                                (row) =>
                                                    row.id ===
                                                    snapshot.parentId,
                                            )?.title ?? 'Vrh prostora'}{' '}
                                            · {snapshot.position}
                                        </p>
                                    )}
                                    {review.showFields && (
                                        <details>
                                            <summary className="cursor-pointer">
                                                Svojstva i izgled
                                            </summary>
                                            <pre className="whitespace-pre-wrap text-xs">
                                                {JSON.stringify(
                                                    snapshot.fields,
                                                    null,
                                                    2,
                                                )}
                                            </pre>
                                        </details>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                    {review.conflicts.map((part) => (
                        <label
                            key={part}
                            className="flex flex-wrap items-center justify-between gap-2"
                        >
                            <span>
                                {part === 'body' && review.overlaps.length
                                    ? `Preklapajući odlomci · ${review.overlaps.slice(0, 8).join(', ')}${review.overlaps.length > 8 ? '…' : ''}`
                                    : mergeLabels[part]}
                            </span>
                            <select
                                className="max-w-full rounded-md border bg-background px-2 py-1.5"
                                value={choices[part] ?? ''}
                                onChange={(event) => {
                                    const choice = event.currentTarget.value;
                                    setDecisions({
                                        version: incoming.version,
                                        choices: {
                                            ...choices,
                                            [part]:
                                                choice === 'latest' ||
                                                choice === 'mine'
                                                    ? choice
                                                    : undefined,
                                        },
                                    });
                                }}
                            >
                                <option value="">Odaberite verziju</option>
                                <option value="mine">Moj nacrt</option>
                                <option value="latest">
                                    Spremljena verzija
                                </option>
                            </select>
                        </label>
                    ))}
                    {!review.candidate.title.trim() && (
                        <p>Unesite naslov stranice.</p>
                    )}
                    {review.candidate.body.length > 500000 && (
                        <p>Skratite tekst prije spajanja.</p>
                    )}
                    <Button
                        size="sm"
                        disabled={busy || uploading || !review.ready}
                        onClick={prepareMerge}
                    >
                        Pregledaj spojeni nacrt
                    </Button>
                </section>
            )}
            {prepared && !review && (
                <p className="text-sm text-muted-foreground" role="status">
                    Promjene su spojene u nacrt. Pregledajte sadržaj i spremite
                    ga za nastavak automatskog spremanja.
                </p>
            )}
            {error && !review && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            {note && (
                <p role="status" className="text-sm">
                    {note}
                </p>
            )}
            {!compactStyle && pageStyle}
            {edit ? (
                <KnowledgeEditor
                    people={people}
                    newBody={newBody}
                    createPage={
                        fresh
                            ? undefined
                            : async (title) => {
                                  uploads.current++;
                                  setUploading(true);
                                  try {
                                      const result = await saveKnowledge({
                                          sectionId: item.sectionId,
                                          parentId: item.id,
                                          title,
                                          body: '',
                                          fields: {},
                                          position: 0,
                                          tags: [],
                                          kind: 'page',
                                      });
                                      if (!result.ok)
                                          throw new Error(result.error);
                                      return {
                                          id: result.item.id,
                                          title: result.item.title,
                                      };
                                  } finally {
                                      uploads.current--;
                                      setUploading(uploads.current > 0);
                                  }
                              }
                    }
                    draft={draft}
                    files={files}
                    rows={rows}
                    update={update}
                    insert={insert}
                    upload={upload}
                    uploading={uploading}
                    properties={properties}
                    focusOnMount={editing}
                />
            ) : (
                <>
                    <h2 className="break-words text-3xl font-bold tracking-tight [overflow-wrap:anywhere] @2xl/wiki:text-4xl">
                        {item.title}
                    </h2>
                    {item.tags.length > 0 && (
                        <p className="break-words text-sm text-muted-foreground">
                            {item.tags.join(' · ')}
                        </p>
                    )}
                    {properties}
                    {item.body && (
                        <KnowledgeMarkdown
                            body={item.body}
                            onCheck={
                                editable && !blocked
                                    ? (body) => {
                                          update({ body });
                                          void perform('save');
                                      }
                                    : undefined
                            }
                        />
                    )}
                </>
            )}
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
        </div>
    );
}
