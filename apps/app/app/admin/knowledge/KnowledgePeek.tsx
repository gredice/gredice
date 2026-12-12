'use client';
import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { loadKnowledgePreview } from './actions';
import { KnowledgeDiscussion } from './KnowledgeDiscussion';
import { KnowledgeDocument } from './KnowledgeDocument';
import { useKnowledgeContext } from './knowledgeHooks';

type Data = Awaited<ReturnType<typeof loadKnowledgePreview>>;
export function KnowledgePeek({
    id,
    onClose,
}: {
    id: string;
    onClose: () => void;
}) {
    const context = useKnowledgeContext();
    const sectionId = context?.sectionId;
    const row = context?.rows.find((r) => r.id === id);
    const [loaded, setLoaded] = useState<{ attempt: number; data: Data }>();
    const [attempt, setAttempt] = useState(0);
    const data = loaded?.attempt === attempt ? loaded.data : undefined;
    const ref = useRef<HTMLDivElement>(null);
    const [confirm, setConfirm] = useState(false);
    const version = row?.version;
    useEffect(() => {
        if (!sectionId || !version) return;
        let active = true;
        void loadKnowledgePreview(sectionId, id)
            .then((result) => {
                if (active) setLoaded({ attempt, data: result });
            })
            .catch(() => {
                if (active) setLoaded({ attempt, data: null });
            });
        return () => {
            active = false;
        };
    }, [sectionId, id, version, attempt]);
    if (!context || !row) return null;
    function close() {
        if (
            ref.current?.querySelector(
                '[data-knowledge-draft],[data-comment-draft]',
            )
        )
            setConfirm(true);
        else onClose();
    }
    const byId = new Map(data?.siblings.map((r) => [r.id, r.properties]));
    return (
        <Modal
            title={row.title}
            open
            onOpenChange={(open) => {
                if (!open) close();
            }}
            disableMobile
            className="ph-no-capture left-auto right-0 top-0 h-dvh max-h-dvh w-full max-w-[46rem] translate-x-0 translate-y-0 [translate:none] transform-none content-start rounded-none p-0 sm:rounded-none"
            overlayClassName="bg-black/10 backdrop-blur-none"
        >
            <div
                data-knowledge-peek=""
                ref={ref}
                className="@container/wiki min-w-0 space-y-5 px-4 pb-14 sm:px-8"
            >
                <div className="flex items-center gap-2 border-b py-3 pr-7 text-sm">
                    <Link
                        prefetch={false}
                        href={`${context.base}/${id}`}
                        className="font-medium hover:underline"
                    >
                        Otvori cijelu stranicu ↗
                    </Link>
                </div>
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
                {data && data.row.sectionId === context.sectionId ? (
                    <>
                        <KnowledgeDocument
                            key={id}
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
                        <KnowledgeDiscussion key={id} id={id} />
                    </>
                ) : data === null ? (
                    <Button
                        variant="outlined"
                        onClick={() => setAttempt((a) => a + 1)}
                    >
                        Učitaj zapis ponovno
                    </Button>
                ) : (
                    <p role="status" className="text-sm text-muted-foreground">
                        Učitavanje zapisa…
                    </p>
                )}
            </div>
        </Modal>
    );
}
