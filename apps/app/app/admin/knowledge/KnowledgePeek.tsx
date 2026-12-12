'use client';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { ArrowDown, ArrowUp, Close } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import Link from 'next/link';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { loadKnowledgePreview } from './actions';
import { KnowledgeCopyLink } from './KnowledgeCopyLink';
import { KnowledgeDiscussion } from './KnowledgeDiscussion';
import { KnowledgeDocument } from './KnowledgeDocument';
import { flushKnowledgeDrafts } from './knowledgeDrafts';
import { useKnowledgeContext } from './knowledgeHooks';

type Data = Awaited<ReturnType<typeof loadKnowledgePreview>>;
export function KnowledgePeek({
    id,
    onClose,
    wide,
    panelRef,
    position,
    count,
    onStep,
    blocked,
}: {
    wide: boolean;
    panelRef: RefObject<HTMLDivElement | null>;
    position: number;
    count: number;
    onStep: (step: number) => void;
    blocked: boolean;
    id: string;
    onClose: () => void;
}) {
    const context = useKnowledgeContext();
    const sectionId = context?.sectionId;
    const row = context?.rows.find((r) => r.id === id);
    const [data, setData] = useState<Data>();
    const [failedAttempt, setFailedAttempt] = useState<number>();
    const [attempt, setAttempt] = useState(0);
    const failed = failedAttempt === attempt;
    const closing = useRef(false);
    useEffect(() => {
        if (wide)
            panelRef.current
                ?.querySelector<HTMLButtonElement>('[data-close-record]')
                ?.focus({ preventScroll: true });
    }, [wide, panelRef]);
    const [confirm, setConfirm] = useState(false);
    const version = row?.version;
    useEffect(() => {
        if (!sectionId || !version) return;
        let active = true;
        void loadKnowledgePreview(sectionId, id)
            .then((result) => {
                // An explicit null includes revoked access. Always clear stale content.
                if (active) {
                    setFailedAttempt(undefined);
                    setData(result);
                }
            })
            .catch(() => {
                // A transient failure must leave the current editor and its drafts mounted.
                if (active) setFailedAttempt(attempt);
            });
        return () => {
            active = false;
        };
    }, [sectionId, id, version, attempt]);
    async function close() {
        if (closing.current) return;
        closing.current = true;
        try {
            if (
                panelRef.current &&
                !(await flushKnowledgeDrafts(panelRef.current))
            ) {
                setConfirm(true);
            } else onClose();
        } finally {
            closing.current = false;
        }
    }
    useEffect(() => {
        if (!wide) return;
        function key(event: KeyboardEvent) {
            if (
                event.key !== 'Escape' ||
                event.defaultPrevented ||
                event.isComposing ||
                document.querySelector(
                    '[role="dialog"], [role="menu"], [role="listbox"]',
                )
            )
                return;
            event.preventDefault();
            if (confirm) setConfirm(false);
            else void close();
        }
        document.addEventListener('keydown', key);
        return () => document.removeEventListener('keydown', key);
    });
    if (!context || !row) return null;
    const byId = new Map(data?.siblings.map((r) => [r.id, r.properties]));
    const contents = (
        <div
            data-knowledge-peek=""
            ref={panelRef}
            className="@container/wiki ph-no-capture min-w-0 space-y-4 px-3 pb-14 sm:px-5"
        >
            <div className="sticky top-0 z-30 flex flex-wrap items-center gap-1 border-b bg-background py-2 text-sm">
                {position >= 0 && (
                    <>
                        <IconButton
                            title="Prethodni zapis"
                            size="sm"
                            disabled={position === 0}
                            onClick={() => onStep(-1)}
                        >
                            <ArrowUp className="size-4" />
                        </IconButton>
                        <span className="text-xs tabular-nums text-muted-foreground">
                            {position + 1} / {count}
                        </span>
                        <IconButton
                            title="Sljedeći zapis"
                            size="sm"
                            disabled={position + 1 >= count}
                            onClick={() => onStep(1)}
                        >
                            <ArrowDown className="size-4" />
                        </IconButton>
                    </>
                )}
                <KnowledgeCopyLink id={id} />
                <Link
                    prefetch={false}
                    href={`${context.base}/${id}`}
                    className="ml-auto text-xs font-medium hover:underline"
                >
                    Otvori cijelu stranicu ↗
                </Link>
                <IconButton
                    title="Zatvori zapis"
                    size="sm"
                    data-close-record=""
                    onClick={() => void close()}
                >
                    <Close className="size-4" />
                </IconButton>
            </div>
            {blocked && !confirm && (
                <p role="alert" className="text-sm text-destructive">
                    Prije promjene zapisa spremite izmjene i dovršite komentar.
                </p>
            )}
            {confirm && (
                <div
                    className="sticky top-1 z-30 space-y-2 rounded-md border bg-background p-3 text-sm shadow"
                    role="alert"
                >
                    <p>Imate nespremljene promjene. Zatvoriti zapis?</p>
                    <div className="flex gap-2">
                        <Button size="sm" onClick={() => setConfirm(false)}>
                            Nastavi uređivati
                        </Button>
                        <Button size="sm" variant="plain" onClick={onClose}>
                            Zatvori bez spremanja
                        </Button>
                    </div>
                </div>
            )}
            {(failed || data === null) && (
                <div
                    role="alert"
                    className="flex flex-wrap items-center gap-2 text-sm"
                >
                    {failed
                        ? 'Nije moguće osvježiti zapis.'
                        : 'Zapis nije dostupan.'}
                    <Button
                        size="sm"
                        variant="outlined"
                        onClick={() => setAttempt((a) => a + 1)}
                    >
                        Učitaj zapis ponovno
                    </Button>
                </div>
            )}
            {data && data.row.sectionId === context.sectionId ? (
                <>
                    <KnowledgeDocument
                        initial={data.row}
                        history={data.history}
                        rows={context.rows}
                        files={context.files}
                        canEdit={context.canEdit && data.canEdit}
                        editing={false}
                        databaseColumns={data.columns}
                        relationRows={context.rows.map(({ id, title }) => ({
                            id,
                            title,
                            properties: byId.get(id),
                        }))}
                        base={context.base}
                        peek
                        onClosePeek={onClose}
                    />
                    <KnowledgeDiscussion id={id} />
                </>
            ) : data === undefined && !failed ? (
                <p role="status" className="text-sm text-muted-foreground">
                    Učitavanje zapisa…
                </p>
            ) : null}
        </div>
    );
    return wide ? (
        <aside
            aria-label={`Zapis · ${row.title}`}
            className="fixed inset-0 z-40 h-dvh min-w-0 overflow-y-auto overscroll-contain border-l bg-background lg:sticky lg:inset-auto lg:top-0 lg:z-auto"
        >
            {contents}
        </aside>
    ) : (
        <Modal
            title={row.title}
            open
            onOpenChange={(open) => {
                if (!open) void close();
            }}
            hideClose
            disableMobile
            className="ph-no-capture left-auto right-0 top-0 h-dvh max-h-dvh w-full max-w-[46rem] translate-x-0 translate-y-0 [translate:none] transform-none content-start rounded-none p-0 sm:rounded-none"
            overlayClassName="bg-black/10 backdrop-blur-none"
        >
            {contents}
        </Modal>
    );
}
