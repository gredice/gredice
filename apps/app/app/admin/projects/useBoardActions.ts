import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
    KnowledgeSort,
} from '@gredice/storage/knowledge';
import { type DragEvent, useRef, useState, useTransition } from 'react';
import { documentDraft } from '../knowledge/knowledgeModel';
import { moveCard } from './boardModel';

export type BoardActions = ReturnType<typeof useBoardActions>;

export function useBoardActions(
    sections: KnowledgeSection[],
    save: (draft: KnowledgeSave) => Promise<string | undefined>,
    sort?: KnowledgeSort,
) {
    const manual = !sort;
    const dragging = useRef<KnowledgeItem | null>(null);
    const [over, setOver] = useState('');
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState('');

    function canEdit(item: KnowledgeSave) {
        return sections.some((s) => s.id === item.sectionId && s.canEdit);
    }

    function run(
        action: () => Promise<string | undefined>,
        onSuccess?: () => void,
    ) {
        if (pending) return;
        setError('');
        startTransition(async () => {
            try {
                const message = await action();
                if (message) setError(message);
                else onSuccess?.();
            } catch {
                setError('Promjenu nije moguće spremiti. Pokušajte ponovno.');
            }
        });
    }

    function submit(draft: KnowledgeSave, onSuccess?: () => void) {
        if (canEdit(draft)) run(() => save(draft), onSuccess);
    }

    function move(
        item: KnowledgeItem,
        status: string,
        lane: KnowledgeItem[],
        target?: KnowledgeItem,
        after?: boolean,
    ) {
        if (!canEdit(item) || (!manual && lane.includes(item))) return;
        try {
            const draft = moveCard(
                item,
                status,
                manual ? lane : undefined,
                target,
                after,
            );
            if (draft) submit(draft);
        } catch {
            setError('Nije moguće promijeniti redoslijed kartica.');
        }
    }

    function resetDrag() {
        dragging.current = null;
        setOver('');
    }

    function source(item: KnowledgeItem) {
        const draggable = !pending && canEdit(item);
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
            onDragEnd: resetDrag,
        };
    }

    function target(
        field: 'status' | 'plannedDate',
        value: string,
        lane: KnowledgeItem[] = [],
        card?: KnowledgeItem,
    ) {
        // Let drops bubble to the lane instead of showing an insertion line
        // between cards whose order is controlled by a saved sort.
        if (!manual && card) return {};
        function isAfter(event: DragEvent) {
            const rect = event.currentTarget.getBoundingClientRect();
            return event.clientY > rect.top + rect.height / 2;
        }
        return {
            'data-plan-over': (!card && over === value) || undefined,
            'data-insert':
                card && over === `${card.id}-after`
                    ? 'after'
                    : card && over === `${card.id}-before`
                      ? 'before'
                      : undefined,
            onDragOver(event: DragEvent) {
                if (!dragging.current || pending) return;
                if (
                    !manual &&
                    field === 'status' &&
                    lane.includes(dragging.current)
                ) {
                    setOver('');
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                setOver(
                    card
                        ? card.id + (isAfter(event) ? '-after' : '-before')
                        : value,
                );
            },
            onDrop(event: DragEvent) {
                const item = dragging.current;
                if (!item || pending) return;
                event.preventDefault();
                event.stopPropagation();
                resetDrag();
                if (field === 'status')
                    move(item, value, lane, card, card && isAfter(event));
                else if (item.fields.plannedDate !== value)
                    submit({
                        ...documentDraft(item),
                        fields: { ...item.fields, plannedDate: value },
                    });
            },
        };
    }

    return {
        manual,
        source,
        target,
        pending,
        error,
        clearError: () => setError(''),
        canEdit,
        run,
        submit,
        move,
    };
}
