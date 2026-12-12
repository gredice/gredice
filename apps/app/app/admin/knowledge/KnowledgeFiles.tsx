'use client';
import type { KnowledgeAttachment } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { fileUrl, inlineImage, uploadFile } from './knowledgeModel';

export function KnowledgeFiles({
    files,
    sectionId,
    canEdit,
    insert,
    upload = (file) => uploadFile(sectionId, file),
}: {
    files: KnowledgeAttachment[];
    sectionId: string;
    canEdit: boolean;
    upload?: (file: File) => Promise<string>;
    insert?: (name: string, url: string, image: boolean) => void;
}) {
    const router = useRouter();
    const [query, setQuery] = useState('');
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');
    const matches = files.filter((f) =>
        f.name.toLocaleLowerCase('hr').includes(query.toLocaleLowerCase('hr')),
    );
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
                <Input
                    type="search"
                    label="Pretraži datoteke"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                {canEdit && (
                    <label className="grid gap-1 text-sm">
                        Priloži datoteku do 4 MB
                        <input
                            type="file"
                            disabled={pending}
                            className="max-w-full"
                            onChange={async (event) => {
                                const file = event.target.files?.[0];
                                event.target.value = '';
                                if (!file) return;
                                setPending(true);
                                try {
                                    const path = await upload(file);
                                    insert?.(
                                        file.name,
                                        path,
                                        inlineImage(file.type),
                                    );
                                    setMessage('Datoteka je spremljena.');
                                    router.refresh();
                                } catch (error) {
                                    setMessage(
                                        error instanceof Error
                                            ? error.message
                                            : 'Prijenos nije uspio.',
                                    );
                                } finally {
                                    setPending(false);
                                }
                            }}
                        />
                    </label>
                )}
            </div>
            <p role="status" className="text-sm">
                {pending ? 'Prijenos…' : message}
            </p>
            {!matches.length && (
                <p className="text-sm text-muted-foreground">Nema datoteka.</p>
            )}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] gap-3">
                {matches.map((f) => (
                    <li
                        key={f.id}
                        className="flex min-w-0 flex-col gap-1 rounded-lg border p-2 text-sm"
                    >
                        <a
                            className="grow break-all hover:underline"
                            href={fileUrl(f.id)}
                            target="_blank"
                            rel="noreferrer"
                        >
                            {inlineImage(f.mime) && (
                                <Image
                                    width={144}
                                    height={80}
                                    unoptimized
                                    loading="lazy"
                                    src={fileUrl(f.id)}
                                    alt=""
                                    className="mb-1 h-20 w-full object-contain"
                                />
                            )}
                            {f.name}
                        </a>
                        <span className="text-xs text-muted-foreground">
                            {Math.ceil(f.size / 1024)} KB
                        </span>
                        {insert && (
                            <Button
                                variant="outlined"
                                onClick={() =>
                                    insert(
                                        f.name,
                                        fileUrl(f.id),
                                        inlineImage(f.mime),
                                    )
                                }
                            >
                                Umetni
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}
