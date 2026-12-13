'use client';
import type {
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { useState } from 'react';
import type { RelationRow } from './DatabaseCell';
import { RecordProperties } from './RecordProperties';

export function DatabaseRecordForm({
    values,
    rows,
    columns,
    parent,
    relations,
    pending,
    add,
}: {
    values: Record<string, string>;
    rows: KnowledgeItem[];
    columns: KnowledgeColumn[];
    parent: KnowledgeItem;
    relations: RelationRow[];
    pending: boolean;
    add: (title: string, values: Record<string, string>) => Promise<void>;
}) {
    const [draft, setDraft] = useState<KnowledgeSave>({
        title: '',
        body: '',
        fields: { properties: values },
        position: 0,
        tags: [],
        kind: 'archive',
        sectionId: parent.sectionId,
        parentId: parent.id,
    });
    const candidates = new Map(relations.map((row) => [row.id, row]));
    for (const { id, title, fields } of rows)
        candidates.set(id, {
            id,
            title,
            parentId: parent.id,
            isRecord: true,
            properties: fields.properties,
        });
    return (
        <form
            className="space-y-4"
            onSubmit={(event) => {
                event.preventDefault();
                void add(draft.title, draft.fields.properties ?? {});
            }}
        >
            <h2 className="font-semibold">Novi zapis</h2>
            <Input
                label="Naslov zapisa"
                name="title"
                fullWidth
                required
                maxLength={512}
                value={draft.title}
                disabled={pending}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <div className="max-h-[50dvh] overflow-y-auto">
                <RecordProperties
                    draft={draft}
                    columns={columns}
                    relationRows={[...candidates.values()]}
                    canEdit={!pending}
                    update={(changes) =>
                        setDraft((prev) => ({ ...prev, ...changes }))
                    }
                />
            </div>
            <Button type="submit" disabled={pending || !draft.title.trim()}>
                Dodaj zapis
            </Button>
        </form>
    );
}
