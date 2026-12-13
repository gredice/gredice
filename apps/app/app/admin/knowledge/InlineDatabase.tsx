'use client';
import { Button } from '@gredice/ui/Button';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { DatabaseWorkspace } from './DatabaseWorkspace';
import { type EmbeddedData, useKnowledgeContext } from './knowledgeHooks';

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
    useEffect(() => {
        const node = element.current;
        if (!node) return;
        const siblings = Array.from(
            document.querySelectorAll('[data-database-source]'),
        ).filter(
            (e) =>
                e.getAttribute('data-database-source') === id &&
                e.getAttribute('data-database-host') === (documentId ?? null),
        );
        setSlot(siblings.indexOf(node));
    }, [id, documentId]);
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
