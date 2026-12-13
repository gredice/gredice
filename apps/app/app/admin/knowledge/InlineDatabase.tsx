'use client';
import { Button } from '@gredice/ui/Button';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { DatabaseWorkspace } from './DatabaseWorkspace';
import { type EmbeddedData, useKnowledgeContext } from './knowledgeHooks';

// Lexical can move an existing block without remounting its React component.
// Observe those moves once for the page and ignore edits inside tables.
const blocks = new Map<
    Element,
    { group: string; setSlot: (slot: number) => void }
>();
let observer: MutationObserver | undefined;

function updateSlots() {
    const counts = new Map<string, number>();
    for (const element of document.querySelectorAll('[data-database-source]')) {
        const block = blocks.get(element);
        if (!block) continue;
        const index = counts.get(block.group) ?? 0;
        counts.set(block.group, index + 1);
        block.setSlot(index);
    }
}

function movedBlock(nodes: NodeList) {
    for (const node of nodes) {
        if (!(node instanceof Element)) continue;
        for (const block of blocks.keys()) {
            if (node.contains(block)) return true;
        }
    }
    return false;
}

function trackSlot(
    element: Element,
    group: string,
    setSlot: (slot: number) => void,
) {
    blocks.set(element, { group, setSlot });
    if (blocks.size > 1 && !observer) {
        observer = new MutationObserver((changes) => {
            if (
                changes.some(
                    ({ addedNodes, removedNodes }) =>
                        movedBlock(addedNodes) || movedBlock(removedNodes),
                )
            )
                updateSlots();
        });
        observer.observe(document.body, { subtree: true, childList: true });
    }
    updateSlots();
    return () => {
        blocks.delete(element);
        if (blocks.size < 2) {
            observer?.disconnect();
            observer = undefined;
        }
        if (blocks.size) updateSlots();
    };
}

export function InlineDatabase({
    id,
    pin,
    pinView,
}: {
    id: string;
    pin?: string;
    pinView?: (view?: string) => void;
}) {
    const element = useRef<HTMLDivElement>(null);
    const [slot, setSlot] = useState<number>();
    const context = useKnowledgeContext();
    const documentId = context?.currentId;
    const row = context?.rows.find(
        (r) => r.id === id && r.isDatabase && !r.isPlanner,
    );
    const [loaded, setLoaded] = useState<{
        source: string;
        attempt: number;
        data: EmbeddedData | null;
    }>();
    const [attempt, setAttempt] = useState(0);
    const scope = context?.preferenceScope;
    const hostId = context?.rows.some((item) => item.id === documentId)
        ? documentId
        : undefined;
    const source = `${scope}:${hostId}:${id}:${slot}`;
    const data =
        loaded?.attempt === attempt && loaded.source === source
            ? loaded.data
            : undefined;
    const sectionId = context?.sectionId;
    const load = context?.loadDatabaseAction;
    const valid = !!row && id !== context?.currentId;
    const rows = context?.rows;
    useEffect(() => {
        if (valid && element.current)
            return trackSlot(element.current, `${documentId}:${id}`, setSlot);
    }, [id, documentId, valid]);
    useEffect(() => {
        if (!load || !sectionId || !valid || !rows || slot === undefined)
            return;
        let active = true;
        void load(sectionId, id, hostId, slot, scope)
            .then((result) => {
                if (active) setLoaded({ source, attempt, data: result });
            })
            .catch(() => {
                if (active) setLoaded({ source, attempt, data: null });
            });
        return () => {
            active = false;
        };
    }, [
        load,
        sectionId,
        id,
        hostId,
        slot,
        scope,
        source,
        valid,
        rows,
        attempt,
    ]);
    if (!context || !valid)
        return (
            <span className="text-sm text-muted-foreground">
                Baza podataka nije dostupna.
            </span>
        );
    return (
        <div
            contentEditable={false}
            className="not-prose my-4 min-w-0 space-y-2"
            data-knowledge-database=""
            ref={element}
            data-database-source={id}
            data-database-host={documentId}
        >
            <Link
                href={`${context.base}/${id}`}
                className="font-semibold hover:underline"
                prefetch={false}
            >
                {row.title} ↗
            </Link>
            {data?.parent.id === id &&
            data.parent.sectionId === context.sectionId ? (
                <DatabaseWorkspace
                    key={source}
                    initialPersonalViews={data.personalViews}
                    embedded
                    slot={slot}
                    pin={pin}
                    pinView={pinView}
                    parent={data.parent}
                    initialRows={data.rows}
                    base={context.base}
                    today={context.today}
                    canEdit={context.canEdit}
                    relations={
                        data.relations ??
                        context.rows.map(({ id, title }) => ({
                            id,
                            title,
                        }))
                    }
                    saveAction={context.saveAction}
                    trashAction={context.trashAction}
                />
            ) : data === null ? (
                <Button
                    size="sm"
                    variant="plain"
                    onClick={() => setAttempt((a) => a + 1)}
                >
                    Učitaj ponovno
                </Button>
            ) : (
                <p className="text-xs text-muted-foreground">
                    Učitavanje baze…
                </p>
            )}
        </div>
    );
}
