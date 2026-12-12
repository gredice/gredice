import type { KnowledgeAttachment } from '@gredice/storage/knowledge';
import { IconButton } from '@gredice/ui/IconButton';
import { ArrowDown, ArrowUp, Clear } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import Image from 'next/image';
import { useState } from 'react';
import {
    fileUrl,
    inlineImage,
    uploadAttachment,
} from '../knowledge/knowledgeModel';
import { moveMedia } from './socialPlannerModel';

type SocialPlanMediaProps = {
    files: KnowledgeAttachment[];
    sectionId: string;
    media: string[];
    canEdit: boolean;
    onChange: (next: string[]) => void;
    onBusy: (busy: boolean) => void;
};

export function SocialPlanMedia({
    files,
    sectionId,
    media,
    canEdit,
    onChange,
    onBusy,
}: SocialPlanMediaProps) {
    const [uploaded, setUploaded] = useState<KnowledgeAttachment[]>([]);
    const [error, setError] = useState('');
    const available = new Map(
        [...files, ...uploaded]
            .filter((file) => file.sectionId === sectionId)
            .map((file) => [file.id, file]),
    );
    const choices = [...available.values()].filter(
        (file) => !media.includes(file.id),
    );

    async function addFiles(selection: File[]) {
        setError('');
        if (media.length + selection.length > 100) {
            setError('U jednom planu može biti najviše 100 priloga.');
            return;
        }
        const next = [...media];
        onBusy(true);
        try {
            for (const file of selection) {
                const attachment = await uploadAttachment(sectionId, file);
                if (attachment.sectionId !== sectionId) {
                    setError('Prilog nije u odabranom odjeljku.');
                    break;
                }
                setUploaded((current) => [...current, attachment]);
                if (!next.includes(attachment.id)) next.push(attachment.id);
            }
        } catch (reason) {
            setError(
                reason instanceof Error
                    ? reason.message
                    : 'Učitavanje nije uspjelo. Provjeri vezu i pokušaj ponovno.',
            );
        } finally {
            onBusy(false);
            if (next.length !== media.length) onChange(next);
        }
    }

    return (
        <div className="space-y-2">
            <h3 className="text-sm font-medium">
                Privatni prilozi · {media.length}
            </h3>
            {media.length > 0 && (
                <ol className="divide-y rounded-md border">
                    {media.map((id, index) => {
                        const file = available.get(id);
                        const href = fileUrl(id);
                        return (
                            <li
                                key={id}
                                className="flex items-center gap-1 p-1.5"
                            >
                                <span className="w-5 shrink-0 text-center text-xs text-muted-foreground">
                                    {index + 1}
                                </span>
                                {file ? (
                                    <a
                                        className="flex min-w-0 flex-1 items-center gap-2 text-sm underline"
                                        href={href}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        {inlineImage(file.mime) && (
                                            <Image
                                                unoptimized
                                                src={href}
                                                alt=""
                                                width={40}
                                                height={40}
                                                className="size-10 shrink-0 rounded object-cover"
                                            />
                                        )}
                                        <span className="break-all">
                                            {file.name}
                                        </span>
                                    </a>
                                ) : (
                                    <span className="flex-1 text-sm text-muted-foreground">
                                        Nedostupan prilog
                                    </span>
                                )}
                                {canEdit && (
                                    <>
                                        <IconButton
                                            title={`Pomakni prilog ${index + 1} gore`}
                                            size="sm"
                                            type="button"
                                            disabled={index === 0}
                                            onClick={() =>
                                                onChange(
                                                    moveMedia(media, index, -1),
                                                )
                                            }
                                        >
                                            <ArrowUp className="size-4" />
                                        </IconButton>
                                        <IconButton
                                            title={`Pomakni prilog ${index + 1} dolje`}
                                            size="sm"
                                            type="button"
                                            disabled={
                                                index === media.length - 1
                                            }
                                            onClick={() =>
                                                onChange(
                                                    moveMedia(media, index, 1),
                                                )
                                            }
                                        >
                                            <ArrowDown className="size-4" />
                                        </IconButton>
                                        <IconButton
                                            title={`Ukloni prilog ${index + 1} iz plana`}
                                            size="sm"
                                            type="button"
                                            onClick={() =>
                                                onChange(
                                                    media.filter(
                                                        (entry) => entry !== id,
                                                    ),
                                                )
                                            }
                                        >
                                            <Clear className="size-4" />
                                        </IconButton>
                                    </>
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
            {canEdit && media.length < 100 && (
                <div className="grid min-w-0 items-center gap-3 sm:grid-cols-2">
                    {choices.length > 0 && (
                        <SelectItems
                            label="Dodaj iz odjeljka"
                            value=""
                            items={[
                                { value: '', label: 'Odaberi datoteku' },
                                ...choices.map((file) => ({
                                    value: file.id,
                                    label: file.name,
                                })),
                            ]}
                            onValueChange={(id) => {
                                if (id) onChange([...media, id]);
                            }}
                        />
                    )}
                    <label className="min-w-0 space-y-1 text-sm">
                        Učitaj datoteke do 4 MB
                        <input
                            type="file"
                            multiple
                            className="block h-10 w-full rounded-md border bg-field p-2"
                            onChange={(event) => {
                                const selection = Array.from(
                                    event.currentTarget.files ?? [],
                                );
                                event.currentTarget.value = '';
                                if (selection.length > 0)
                                    void addFiles(selection);
                            }}
                        />
                    </label>
                </div>
            )}
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
        </div>
    );
}
