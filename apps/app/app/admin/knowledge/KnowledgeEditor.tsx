'use client';
import type {
    KnowledgeAttachment,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { KnowledgeFiles } from './KnowledgeFiles';
import { KnowledgeMarkdown } from './KnowledgeMarkdown';
import { parentOptions, type Summary } from './knowledgeModel';

const RichEditor = dynamic(
    () =>
        import('../cms/pages/CmsPageMarkdownEditor').then(
            (m) => m.CmsPageMarkdownEditor,
        ),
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
}: {
    draft: KnowledgeSave;
    rows: Summary[];
    files: KnowledgeAttachment[];
    insert: (name: string, url: string, image?: boolean) => void;
    upload: (file: File) => Promise<string>;
    uploading: boolean;
    update: (changes: Partial<KnowledgeSave>) => void;
}) {
    const [mode, setMode] = useState<'rich' | 'markdown' | 'preview'>('rich');
    const [parseError, setParseError] = useState(false);
    const [tags, setTags] = useState(draft.tags.join(', '));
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
        <div className="space-y-3">
            <Input
                fullWidth
                label="Naslov"
                required
                maxLength={512}
                value={draft.title}
                onChange={(event) => update({ title: event.target.value })}
            />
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
                        update({ position: Number(event.target.value) })
                    }
                />
            </div>
            {draft.kind === 'page' && (
                <SelectItems
                    label="Nadređena stranica"
                    items={[
                        { value: '', label: 'Vrh prostora' },
                        ...parentOptions(rows, draft.id ?? '').map((row) => ({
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
            <div className="flex flex-wrap gap-1">
                {(['rich', 'markdown', 'preview'] as const).map((value) => (
                    <Button
                        size="sm"
                        key={value}
                        disabled={uploading}
                        aria-pressed={mode === value}
                        variant={mode === value ? 'solid' : 'outlined'}
                        onClick={() => setMode(value)}
                    >
                        {
                            {
                                rich: 'Uređivač',
                                markdown: 'Markdown',
                                preview: 'Pregled',
                            }[value]
                        }
                    </Button>
                ))}
            </div>
            {parseError && (
                <p role="status" className="text-sm">
                    Za ovaj sadržaj koristite Markdown prikaz.
                </p>
            )}
            {mode === 'preview' ? (
                <KnowledgeMarkdown body={draft.body} />
            ) : mode === 'markdown' ? (
                <textarea
                    aria-label="Markdown sadržaj"
                    className="min-h-72 w-full rounded-lg border bg-field p-3 font-mono text-sm"
                    value={draft.body}
                    onChange={(e) => update({ body: e.target.value })}
                />
            ) : (
                <RichEditor
                    value={draft.body}
                    onChange={(body) => update({ body })}
                    placeholder="Upišite sadržaj…"
                    privateUpload={upload}
                    onParseError={() => {
                        setParseError(true);
                        setMode('markdown');
                    }}
                />
            )}
            <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                    Poveži stranicu ili zapis
                </summary>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="min-w-0 flex-1">
                        <SelectItems
                            label="Stranica"
                            items={rows
                                .filter((row) => row.id !== draft.id)
                                .map((r) => ({ value: r.id, label: r.title }))}
                            value={link}
                            onValueChange={setLink}
                        />
                    </div>
                    <Button
                        variant="outlined"
                        disabled={!link}
                        onClick={() =>
                            insert(
                                rows.find((r) => r.id === link)?.title ??
                                    'Stranica',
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
                        items={records.map(({ value, label }) => ({
                            value,
                            label,
                        }))}
                        value={type}
                        onValueChange={setType}
                    />
                    <Input
                        label="ID zapisa"
                        type="number"
                        value={record}
                        onChange={(e) => setRecord(e.target.value)}
                    />
                    <Button
                        variant="outlined"
                        disabled={!Number.isSafeInteger(id) || id < 1}
                        onClick={() =>
                            target &&
                            insert(`${target.label} ${id}`, target.href(id))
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
                            insert('Dostave', KnownPages.DeliveryRequests)
                        }
                    >
                        Dostave
                    </Button>
                </div>
            </details>
            <details className="rounded-lg border p-3">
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
    );
}
