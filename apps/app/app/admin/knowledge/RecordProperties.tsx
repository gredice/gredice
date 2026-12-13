'use client';
import type {
    KnowledgeColumn,
    KnowledgeSave,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import { useState } from 'react';
import { DatabaseCell, type RelationRow } from './DatabaseCell';
import { projectRows } from './databaseCalculation';
import { property } from './databaseModel';

export function RecordProperties({
    draft,
    columns,
    relationRows,
    canEdit,
    update,
}: {
    draft: KnowledgeSave;
    columns: KnowledgeColumn[];
    relationRows: RelationRow[];
    canEdit: boolean;
    update: (changes: Partial<KnowledgeSave>) => void;
}) {
    const [opened, setOpened] = useState(false);
    const visible = columns.filter((c) => !c.hidden);
    if (!visible.length) return null;
    const siblings = relationRows.flatMap((row) =>
        row.properties &&
        row.id !== draft.id &&
        (!row.parentId || row.parentId === draft.parentId)
            ? [
                  {
                      id: row.id,
                      parentId: row.parentId ?? draft.parentId,
                      title: row.title,
                      fields: { properties: row.properties },
                  },
              ]
            : [],
    );
    const [item] = projectRows([draft, ...siblings], columns, relationRows);
    const fields = (
        <dl className="divide-y border-y text-sm">
            {visible.map((column) => (
                <div
                    key={column.key}
                    className="grid items-center gap-1 py-1 @lg/wiki:grid-cols-[11rem_minmax(0,1fr)]"
                >
                    <dt className="text-muted-foreground [overflow-wrap:anywhere]">
                        {column.name}
                    </dt>
                    <dd className="min-w-0">
                        <DatabaseCell
                            column={column}
                            label={column.name}
                            value={property(item, column.key)}
                            editable={canEdit}
                            options={Array.from(
                                new Set([
                                    ...(column.options ?? []),
                                    ...siblings.flatMap((row) =>
                                        (column.type === 'multi'
                                            ? property(row, column.key).split(
                                                  ',',
                                              )
                                            : [property(row, column.key)]
                                        )
                                            .map((p) => p.trim())
                                            .filter(Boolean),
                                    ),
                                ]),
                            )}
                            relations={relationRows}
                            onCommit={async (value) => {
                                update({
                                    fields: {
                                        ...draft.fields,
                                        properties: {
                                            ...draft.fields.properties,
                                            [column.key]: value,
                                        },
                                    },
                                });
                                return true;
                            }}
                        />
                    </dd>
                </div>
            ))}
        </dl>
    );
    return (
        <>
            <div className="hidden sm:block">{fields}</div>
            <div className="sm:hidden">
                <Button
                    fullWidth
                    onClick={() => setOpened(true)}
                    variant="outlined"
                    size="sm"
                >
                    {canEdit ? 'Uredi svojstva' : 'Svojstva'} · {visible.length}
                </Button>
            </div>
            <Modal
                open={opened}
                onOpenChange={setOpened}
                title="Svojstva zapisa"
                className="ph-no-capture sm:max-w-lg"
            >
                <h2 className="mb-3 text-base font-semibold">
                    Svojstva zapisa
                </h2>
                {opened && fields}
                <Button
                    className="mt-3"
                    fullWidth
                    onClick={() => setOpened(false)}
                >
                    Gotovo
                </Button>
            </Modal>
        </>
    );
}
