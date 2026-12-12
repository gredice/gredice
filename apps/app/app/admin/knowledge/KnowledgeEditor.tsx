'use client';
import type {
    KnowledgeAttachment,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import dynamic from 'next/dynamic';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { KnowledgeFiles } from './KnowledgeFiles';
import {
    knowledgeTemplates,
    parentOptions,
    type Summary,
} from './knowledgeModel';

const RichEditor = dynamic(
    () => import('./KnowledgeRichEditor').then((m) => m.KnowledgeRichEditor),
    { ssr: false, loading: () => <p>Učitavanje uređivača…</p> },
);

export function KnowledgeEditor({
    draft,
    rows,
    files,
    update,
    insert,
    upload,
    uploading,
    properties,
    focusOnMount,
    createPage,
    people,
    newBody,
}: {
    draft: KnowledgeSave;
    rows: Summary[];
    files: KnowledgeAttachment[];
    insert: (name: string, url: string, image?: boolean) => void;
    upload: (file: File) => Promise<string>;
    uploading: boolean;
    properties: ReactNode;
    focusOnMount: boolean;
    people: { id: string; name: string; mentionKey?: string }[];
    newBody?: string;
    createPage?: (title: string) => Promise<{ id: string; title: string }>;
    update: (changes: Partial<KnowledgeSave>) => void;
}) {
    const database = draft.kind === 'archive' && !draft.fields.properties;
    const [expanded, setExpanded] = useState(!database);
    const [mode, setMode] = useState<'rich' | 'markdown'>('rich');
    const root = useRef<HTMLDivElement>(null);
    const title = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        if (newBody !== undefined) title.current?.focus();
    }, [newBody]);
    useEffect(() => {
        const input = title.current;
        if (!input || input.value !== draft.title) return;
        function fit() {
            if (!input) return;
            input.style.height = 'auto';
            input.style.height = `${input.scrollHeight}px`;
        }
        fit();
        const observer = new ResizeObserver(() => {
            if (input.scrollHeight !== input.clientHeight) fit();
        });
        observer.observe(input);
        return () => observer.disconnect();
    }, [draft.title]);
    const [parseError, setParseError] = useState(false);
    const [tags, setTags] = useState(draft.tags.join(', '));
    useEffect(() => {
        if (
            tags
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .join(', ') !== draft.tags.join(', ')
        )
            setTags(draft.tags.join(', '));
    }, [draft.tags, tags]);
    const [link, setLink] = useState('');
    const [record, setRecord] = useState('');
    const [type, setType] = useState('bed');
    const records = [
        { label: 'Gredica', value: 'bed', href: KnownPages.RaisedBed },
        { label: 'Farma', value: 'farm', href: KnownPages.Farm },
        { label: 'Radnja', value: 'operation', href: KnownPages.Operation },
        {
            label: 'Biljka',
            value: 'plant',
            href: (id: number) => KnownPages.DirectoryEntity('plant', id),
        },
    ];
    const target = records.find((r) => r.value === type);
    const id = Number(record);
    return (
        <div className="space-y-3" ref={root}>
            <textarea
                ref={title}
                aria-label="Naslov"
                className="block w-full resize-none overflow-hidden border-none bg-transparent p-0 text-3xl font-bold leading-tight tracking-tight placeholder:text-muted-foreground/60 focus:outline-none @2xl/wiki:text-4xl"
                rows={1}
                placeholder="Bez naslova"
                maxLength={512}
                value={draft.title}
                onChange={(event) =>
                    update({
                        title: event.target.value.replace(/[\r\n]+/g, ' '),
                    })
                }
                onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing)
                        return;
                    event.preventDefault();
                    if (!expanded) {
                        setExpanded(true);
                        return;
                    }
                    root.current
                        ?.querySelector<HTMLElement>(
                            '[contenteditable="true"],textarea[aria-label="Markdown sadržaj"]',
                        )
                        ?.focus();
                }}
            />
            {properties}
            {newBody !== undefined && draft.body === newBody && (
                <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-1 text-xs text-muted-foreground">
                        Predlošci
                    </span>
                    {knowledgeTemplates.slice(1).map((template) => (
                        <Button
                            key={template.label}
                            variant="plain"
                            size="xs"
                            onClick={() => {
                                update({
                                    title: draft.title.trim()
                                        ? draft.title
                                        : template.label,
                                    body: [newBody, template.body]
                                        .filter(Boolean)
                                        .join('\n\n'),
                                });
                            }}
                        >
                            {template.label}
                        </Button>
                    ))}
                </div>
            )}
            {database && (
                <Button
                    size="sm"
                    variant="plain"
                    aria-expanded={expanded}
                    disabled={uploading}
                    onClick={() => setExpanded(!expanded)}
                >
                    {expanded
                        ? 'Sakrij opis i postavke'
                        : draft.body
                          ? 'Opis i postavke baze'
                          : 'Dodaj opis ili uredi postavke'}
                </Button>
            )}
            {expanded && (
                <>
                    {parseError && (
                        <p role="status" className="text-sm">
                            Za ovaj sadržaj koristite Markdown prikaz.
                        </p>
                    )}
                    {mode === 'markdown' ? (
                        <textarea
                            aria-label="Markdown sadržaj"
                            className="min-h-72 w-full rounded-lg border bg-field p-3 font-mono text-sm"
                            value={draft.body}
                            onChange={(e) => update({ body: e.target.value })}
                        />
                    ) : (
                        <div className="@2xl/wiki:-ml-11">
                            <RichEditor
                                people={people}
                                createPage={createPage}
                                value={draft.body}
                                onChange={(body) => update({ body })}
                                rows={rows.filter((row) => row.id !== draft.id)}
                                upload={upload}
                                focusOnMount={focusOnMount}
                                onParseError={() => {
                                    setParseError(true);
                                    setMode('markdown');
                                }}
                            />
                        </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-1 text-muted-foreground">
                        <div className="flex gap-1">
                            {(['rich', 'markdown'] as const).map((value) => (
                                <Button
                                    size="sm"
                                    key={value}
                                    disabled={uploading}
                                    aria-pressed={mode === value}
                                    variant={
                                        mode === value ? 'outlined' : 'plain'
                                    }
                                    onClick={() => {
                                        setParseError(false);
                                        setMode(value);
                                    }}
                                >
                                    {value === 'rich' ? 'Blokovi' : 'Markdown'}
                                </Button>
                            ))}
                        </div>
                        {mode === 'rich' && (
                            <details className="relative text-xs text-muted-foreground">
                                <summary className="cursor-pointer">
                                    Prečaci
                                </summary>
                                <ul className="absolute right-0 z-30 mt-1 w-56 space-y-2 rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg">
                                    <li>
                                        <kbd>/</kbd> · Novi blok u praznom retku
                                    </li>
                                    <li>
                                        <kbd>@</kbd> · Spomeni osobu ili
                                        stranicu
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + /</kbd> · Radnje bloka
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + D</kbd> · Dupliciraj
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + Shift + ↑ ↓</kbd> ·
                                        Premjesti
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + K</kbd> · Poveznica
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + S</kbd> · Spremi
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + Alt + N</kbd> · Nova
                                        stranica
                                    </li>
                                    <li>
                                        <kbd>Ctrl / ⌘ + Alt + C</kbd> · Kopiraj
                                        poveznicu
                                    </li>
                                </ul>
                            </details>
                        )}
                    </div>
                    <details className="text-sm text-muted-foreground">
                        <summary className="cursor-pointer rounded py-1 hover:text-foreground">
                            Postavke i prilozi
                            {draft.tags.length
                                ? ` · ${draft.tags.join(' · ')}`
                                : ''}
                        </summary>
                        <div className="space-y-3 rounded-lg bg-muted/30 p-3 text-foreground">
                            <details className="text-sm">
                                <summary className="mb-2 cursor-pointer text-muted-foreground">
                                    Oznake i položaj{' '}
                                    {draft.tags.length
                                        ? `· ${draft.tags.join(' · ')}`
                                        : ''}
                                </summary>
                                <div className="grid min-w-0 gap-2 @2xl/wiki:grid-cols-2">
                                    <Input
                                        fullWidth
                                        label="Oznake odvojene zarezom"
                                        value={tags}
                                        onChange={(event) => {
                                            setTags(event.target.value);
                                            update({
                                                tags: event.target.value
                                                    .split(',')
                                                    .map((s) => s.trim())
                                                    .filter(Boolean),
                                            });
                                        }}
                                    />
                                    <Input
                                        label="Redoslijed"
                                        type="number"
                                        value={draft.position}
                                        onChange={(event) =>
                                            update({
                                                position: Number(
                                                    event.target.value,
                                                ),
                                            })
                                        }
                                    />
                                </div>
                                {draft.kind === 'page' && (
                                    <SelectItems
                                        label="Nadređena stranica"
                                        items={[
                                            {
                                                value: '',
                                                label: 'Vrh prostora',
                                            },
                                            ...parentOptions(
                                                rows,
                                                draft.id ?? '',
                                            ).map((row) => ({
                                                value: row.id,
                                                label: row.title,
                                            })),
                                        ]}
                                        value={draft.parentId ?? ''}
                                        onValueChange={(value) =>
                                            update({ parentId: value || null })
                                        }
                                    />
                                )}
                            </details>
                            <details className="pt-1">
                                <summary className="cursor-pointer text-sm font-medium">
                                    {draft.kind === 'page'
                                        ? 'Poveži stranicu, bazu ili zapis'
                                        : 'Poveži stranicu ili zapis'}
                                </summary>
                                {draft.kind === 'page' && (
                                    <div className="mt-3">
                                        <SelectItems
                                            label="Ugrađena baza podataka"
                                            items={[
                                                {
                                                    value: '',
                                                    label: 'Bez baze',
                                                },
                                                ...rows
                                                    .filter(
                                                        (row) => row.isDatabase,
                                                    )
                                                    .map((row) => ({
                                                        value: row.id,
                                                        label: row.title,
                                                    })),
                                            ]}
                                            value={
                                                draft.fields.linkedDatabaseId ??
                                                ''
                                            }
                                            onValueChange={(id) =>
                                                update({
                                                    fields: {
                                                        ...draft.fields,
                                                        linkedDatabaseId:
                                                            id || undefined,
                                                    },
                                                })
                                            }
                                        />
                                    </div>
                                )}
                                <div className="mt-3 flex flex-wrap items-end gap-2">
                                    <div className="min-w-0 flex-1">
                                        <SelectItems
                                            label="Stranica"
                                            items={rows
                                                .filter(
                                                    (row) =>
                                                        row.id !== draft.id,
                                                )
                                                .map((r) => ({
                                                    value: r.id,
                                                    label: r.title,
                                                }))}
                                            value={link}
                                            onValueChange={setLink}
                                        />
                                    </div>
                                    <Button
                                        variant="outlined"
                                        disabled={!link}
                                        onClick={() =>
                                            insert(
                                                rows.find((r) => r.id === link)
                                                    ?.title ?? 'Stranica',
                                                `/knowledge/${link}`,
                                            )
                                        }
                                    >
                                        Dodaj vezu
                                    </Button>
                                </div>
                                <div className="mt-3 flex flex-wrap items-end gap-2">
                                    <SelectItems
                                        label="Vrsta zapisa"
                                        items={records.map(
                                            ({ value, label }) => ({
                                                value,
                                                label,
                                            }),
                                        )}
                                        value={type}
                                        onValueChange={setType}
                                    />
                                    <Input
                                        label="ID zapisa"
                                        type="number"
                                        value={record}
                                        onChange={(e) =>
                                            setRecord(e.target.value)
                                        }
                                    />
                                    <Button
                                        variant="outlined"
                                        disabled={
                                            !Number.isSafeInteger(id) || id < 1
                                        }
                                        onClick={() =>
                                            target &&
                                            insert(
                                                `${target.label} ${id}`,
                                                target.href(id),
                                            )
                                        }
                                    >
                                        Dodaj zapis
                                    </Button>
                                    <Button
                                        variant="plain"
                                        onClick={() =>
                                            insert(
                                                'Dokumentacija farmera',
                                                KnownPages.FarmerDocumentation,
                                            )
                                        }
                                    >
                                        Priručnik
                                    </Button>
                                    <Button
                                        variant="plain"
                                        onClick={() =>
                                            insert(
                                                'Dostave',
                                                KnownPages.DeliveryRequests,
                                            )
                                        }
                                    >
                                        Dostave
                                    </Button>
                                </div>
                            </details>
                            <details className="pt-1">
                                <summary className="mb-1 cursor-pointer text-sm font-medium">
                                    Datoteke prostora
                                </summary>
                                <KnowledgeFiles
                                    files={files}
                                    sectionId={draft.sectionId}
                                    canEdit
                                    insert={insert}
                                    upload={upload}
                                />
                            </details>
                        </div>
                    </details>
                </>
            )}
        </div>
    );
}
