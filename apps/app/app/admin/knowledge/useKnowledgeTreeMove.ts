import { type DragEvent, useState, useTransition } from 'react';
import { parentOptions, type Summary } from './knowledgeModel';

type Change = Promise<{ ok: boolean; error?: string }>;
export type MovePage = (
    id: string,
    version: number,
    parentId: string | null,
) => Change;
export type ReorderPage = (
    id: string,
    version: number,
    parentId: string | null,
    relativeId: string,
    after: boolean,
) => Change;
export type Placement = 'before' | 'after' | 'inside';

export function isTreePage(row: Summary) {
    return (
        !row.trashedAt &&
        (row.kind === 'page' || (row.kind === 'archive' && !!row.isDatabase))
    );
}

export function blockedPage(id: string) {
    return Array.from(document.querySelectorAll('[data-knowledge-draft]')).some(
        (element) => element.getAttribute('data-knowledge-draft') === id,
    );
}

export function useKnowledgeTreeMove(
    rows: Summary[],
    moveAction: MovePage | undefined,
    reorderAction: ReorderPage | undefined,
    reveal: (parent: string) => void,
) {
    const [dragging, setDragging] = useState<Summary>();
    const [picker, setPicker] = useState<Summary>();
    const [over, setOver] = useState<string>();
    const [pending, start] = useTransition();
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const source = dragging ?? picker;
    const available = source
        ? parentOptions(rows, source.id).filter(
              (row) => row.sectionId === source.sectionId && isTreePage(row),
          )
        : [];
    const targets = available.filter(
        (row) => row.kind === 'page' && row.id !== source?.parentId,
    );
    const parents = new Set(
        rows
            .filter(
                (row) =>
                    row.kind === 'page' && row.sectionId === source?.sectionId,
            )
            .map((row) => row.id),
    );
    const siblings = reorderAction
        ? available.filter((row) => !row.parentId || parents.has(row.parentId))
        : [];
    const ids = new Set(targets.map((row) => row.id));
    const relative = new Map(siblings.map((row) => [row.id, row]));

    function movable(row: Summary) {
        return !!moveAction && isTreePage(row);
    }

    function reset() {
        setDragging(undefined);
        setOver(undefined);
    }

    function move(target: string | null, placement: Placement = 'inside') {
        reset();
        if (!moveAction || !source || pending || !movable(source)) return;
        const sibling =
            placement !== 'inside' && target ? relative.get(target) : undefined;
        if (placement === 'inside') {
            if (target === source.parentId || (target && !ids.has(target)))
                return;
        } else if (!sibling || !reorderAction) return;
        if (blockedPage(source.id)) {
            setError('Najprije spremite promjene na ovoj stranici.');
            return;
        }
        setError('');
        start(async () => {
            try {
                const parent = sibling ? sibling.parentId : target;
                const result =
                    sibling && reorderAction
                        ? await reorderAction(
                              source.id,
                              source.version,
                              parent,
                              sibling.id,
                              placement === 'after',
                          )
                        : await moveAction(source.id, source.version, parent);
                if (!result.ok) {
                    setError(result.error || 'Premještanje nije uspjelo.');
                    return;
                }
                setPicker(undefined);
                if (parent) reveal(parent);
                setNotice('Stranica je premještena.');
            } catch {
                setError('Premještanje nije uspjelo. Pokušajte ponovno.');
            }
        });
    }

    function clearMessages() {
        setError('');
        setNotice('');
    }

    function drag(row: Summary) {
        if (!movable(row)) return;
        return {
            draggable: !pending,
            onDragStart(event: DragEvent) {
                if (pending || event.currentTarget !== event.target) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData(
                    'application/x-gredice-page',
                    'move',
                );
                clearMessages();
                setDragging(row);
            },
            onDragEnd: reset,
        };
    }

    function drop(target: string | null) {
        if (
            !dragging ||
            (target
                ? !ids.has(target) && !relative.has(target)
                : !dragging.parentId)
        )
            return;
        function position(event: DragEvent): Placement | undefined {
            if (!target) return 'inside';
            if (relative.has(target)) {
                const { top, height } =
                    event.currentTarget.getBoundingClientRect();
                const fraction = (event.clientY - top) / height;
                if (fraction < 0.25) return 'before';
                if (fraction > 0.75) return 'after';
            }
            if (ids.has(target)) return 'inside';
        }
        return {
            'data-tree-over':
                over === `${target}-inside`
                    ? 'inside'
                    : over === `${target}-before`
                      ? 'before'
                      : over === `${target}-after`
                        ? 'after'
                        : undefined,
            onDragOver(event: DragEvent) {
                const at = position(event);
                if (at) event.preventDefault();
                setOver(at ? `${target}-${at}` : undefined);
            },
            onDragLeave(event: DragEvent) {
                if (
                    event.relatedTarget instanceof Node &&
                    event.currentTarget.contains(event.relatedTarget)
                )
                    return;
                setOver(undefined);
            },
            onDrop(event: DragEvent) {
                event.preventDefault();
                const at = position(event);
                if (at) move(target, at);
                else reset();
            },
        };
    }

    return {
        drag,
        drop,
        movable,
        dragging,
        error,
        notice,
        picker,
        targets,
        siblings,
        pending,
        move,
        pick(row?: Summary) {
            clearMessages();
            setPicker(row);
        },
    };
}
