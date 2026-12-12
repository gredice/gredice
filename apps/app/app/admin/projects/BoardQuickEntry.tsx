import type { KnowledgeSection } from '@gredice/storage/knowledge';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { Add } from '@gredice/ui/icons';
import { useState } from 'react';

export type QuickEntry = {
    title: string;
    sectionId?: string;
    done: () => void;
};

export function BoardQuickEntry({
    label,
    pending,
    create,
    destinations,
}: {
    label: string;
    pending: boolean;
    create: (entry: QuickEntry) => void;
    destinations?: KnowledgeSection[];
}) {
    const [title, setTitle] = useState('');
    const [chosen, setChosen] = useState('');
    const section =
        destinations?.length === 1
            ? destinations[0]
            : destinations?.find((s) => s.id === chosen);
    const ready = title.trim() && !pending && (!destinations || !!section);
    return (
        <form
            className="mb-2 space-y-1"
            onSubmit={(event) => {
                event.preventDefault();
                if (ready)
                    create({
                        title: title.trim(),
                        sectionId: section?.id,
                        done: () => setTitle(''),
                    });
            }}
        >
            <Input
                aria-label={label}
                placeholder="Brzo dodaj…"
                fullWidth
                className="h-9 pr-1 max-md:h-11 max-md:[&_input]:text-base"
                value={title}
                readOnly={pending}
                maxLength={512}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') setTitle('');
                }}
                endDecorator={
                    <IconButton
                        title="Dodaj"
                        size="xs"
                        className="max-md:size-10"
                        type="submit"
                        disabled={!ready}
                    >
                        <Add className="size-4" />
                    </IconButton>
                }
            />
            {title.trim() && destinations && destinations.length > 1 && (
                <select
                    className="h-8 max-md:h-11 w-full min-w-0 rounded-md border bg-card px-1 text-xs"
                    aria-label={`Odjeljak · ${label}`}
                    value={section?.id ?? ''}
                    onChange={(event) => setChosen(event.target.value)}
                    required
                    disabled={pending}
                >
                    <option value="">Odaberi odjeljak</option>
                    {destinations.map((s) => (
                        <option key={s.id} value={s.id}>
                            {s.name}
                        </option>
                    ))}
                </select>
            )}
        </form>
    );
}
