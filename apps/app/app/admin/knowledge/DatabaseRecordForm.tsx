'use client';
import type {
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { useState } from 'react';
import { useUnsavedChangesGuard } from '../../../components/shared/useUnsavedChangesGuard';
import type { RelationRow } from './DatabaseCell';
import { RecordProperties } from './RecordProperties';

export function DatabaseRecordForm({
    values,
    rows,
    columns,
    parent,
    relations,
    pending,
    error,
    close,
    add,
}: {
    values: Record<string, string>;
    rows: KnowledgeItem[];
    columns: KnowledgeColumn[];
    parent: KnowledgeItem;
    relations: RelationRow[];
    pending: boolean;
    error: string;
    close: () => void;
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
    const [isDiscarding, setIsDiscarding] = useState(false);
    // The view can fill in some properties, which are not the admin's own text.
    const isChanged =
        draft.title.trim() !== '' ||
        columns.some(
            ({ key }) =>
                (draft.fields.properties?.[key] ?? '') !== (values[key] ?? ''),
        );
    useUnsavedChangesGuard(isChanged);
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
        <Modal
            open
            onOpenChange={(open) => {
                if (open || pending) return;
                if (isChanged) setIsDiscarding(true);
                else close();
            }}
            title="Novi zapis"
            dismissible={!pending}
            className="ph-no-capture max-w-md"
        >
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
                    onChange={(e) =>
                        setDraft({ ...draft, title: e.target.value })
                    }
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
            {error && (
                <p className="mt-3 text-sm text-red-600" role="alert">
                    {error}
                </p>
            )}
            {isDiscarding && (
                <ModalConfirm
                    open
                    title="Potvrda"
                    header="Odbaciti nespremljene promjene?"
                    confirmLabel="Odbaci"
                    onOpenChange={setIsDiscarding}
                    onConfirm={close}
                />
            )}
        </Modal>
    );
}
