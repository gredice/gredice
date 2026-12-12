import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { type DragEvent, useRef, useState } from 'react';
import { type DatabaseViewProps, dateValue, property } from './databaseModel';

export function useDatabaseViewDrag({
    column,
    canEdit,
    pending,
    onChange,
}: Pick<DatabaseViewProps, 'column' | 'canEdit' | 'pending' | 'onChange'>) {
    // Keep the actual record in this view. Dropping a file, text, or a card
    // dragged from a different database must never update this one.
    const dragged = useRef<KnowledgeItem | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const enabled = canEdit && !pending;

    function reset() {
        dragged.current = null;
        setOver(null);
    }

    function move(row: KnowledgeItem, value: string) {
        const current = property(row, column.key);
        if (
            !enabled ||
            current === value ||
            (column.type === 'date' && dateValue(current) === value)
        )
            return;
        return onChange(row, column.key, value);
    }

    function source(row: KnowledgeItem) {
        return {
            draggable: enabled,
            onDragStart(event: DragEvent) {
                if (!enabled || event.target !== event.currentTarget) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData(
                    'application/x-gredice-record',
                    'move',
                );
                dragged.current = row;
            },
            onDragEnd: reset,
        };
    }

    function target(
        value: string,
        place?: (row: KnowledgeItem, event: DragEvent) => void,
    ) {
        return {
            'data-drop-target': over === value || undefined,
            onDragOver(event: DragEvent) {
                if (!enabled || !dragged.current) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setOver(value);
            },
            onDragLeave(event: DragEvent) {
                if (
                    over === value &&
                    !(
                        event.relatedTarget instanceof Node &&
                        event.currentTarget.contains(event.relatedTarget)
                    )
                )
                    setOver(null);
            },
            onDrop(event: DragEvent) {
                const row = dragged.current;
                if (!row) return;
                event.preventDefault();
                reset();
                if (enabled && place) place(row, event);
                else void move(row, value);
            },
        };
    }

    return { source, target, move };
}
