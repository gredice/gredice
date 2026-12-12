import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { type DragEvent, useRef, useState, useTransition } from 'react';
import { documentDraft } from '../knowledge/knowledgeModel';

export type PlanDrag = ReturnType<typeof usePlanDrag>;

export function usePlanDrag(
    sections: KnowledgeSection[],
    save: (plan: KnowledgeSave) => Promise<string | undefined>,
) {
    const dragging = useRef<KnowledgeItem | null>(null);
    const [over, setOver] = useState('');
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState('');

    function source(item: KnowledgeItem) {
        const draggable =
            !pending &&
            sections.some(
                (section) => section.id === item.sectionId && section.canEdit,
            );
        return {
            draggable,
            onDragStart(event: DragEvent) {
                if (!draggable || event.target !== event.currentTarget) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.effectAllowed = 'move';
                dragging.current = item;
                setError('');
            },
            onDragEnd() {
                dragging.current = null;
                setOver('');
            },
        };
    }

    function target(field: 'status' | 'plannedDate', value: string) {
        return {
            'data-plan-over': over === value || undefined,
            onDragOver(event: DragEvent) {
                if (!dragging.current || pending) return;
                event.preventDefault();
                setOver(value);
            },
            onDrop(event: DragEvent) {
                const item = dragging.current;
                if (!item || pending) return;
                event.preventDefault();
                dragging.current = null;
                setOver('');
                if (item.fields[field] === value) return;
                startTransition(async () => {
                    try {
                        const message = await save({
                            ...documentDraft(item),
                            fields: { ...item.fields, [field]: value },
                        });
                        if (message) setError(message);
                    } catch {
                        setError('Promjena nije spremljena. Pokušaj ponovno.');
                    }
                });
            },
        };
    }

    return { source, target, pending, error, clearError: () => setError('') };
}
