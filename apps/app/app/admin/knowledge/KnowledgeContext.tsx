'use client';
import dynamic from 'next/dynamic';
import { type ReactNode, useState } from 'react';
import { KnowledgeContext, type Workspace } from './knowledgeHooks';

const SidePeek = dynamic(
    () => import('./KnowledgePeek').then((m) => m.KnowledgePeek),
    { ssr: false },
);
export function KnowledgeContextProvider({
    children,
    ...value
}: Workspace & { children: ReactNode }) {
    const [opened, setOpened] = useState<{
        id: string;
        trigger: HTMLElement;
        from?: string;
    }>();
    const peek =
        opened &&
        value.currentId === opened.from &&
        value.rows.some((r) => r.id === opened.id)
            ? opened
            : undefined;
    function close() {
        setOpened(undefined);
        requestAnimationFrame(() =>
            peek?.trigger.focus({ preventScroll: true }),
        );
    }
    return (
        <KnowledgeContext.Provider value={value}>
            <div
                className="contents"
                onClickCapture={(event) => {
                    if (
                        event.defaultPrevented ||
                        event.button !== 0 ||
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey ||
                        !(event.target instanceof Element)
                    )
                        return;
                    const anchor = event.target.closest('a');
                    if (
                        !anchor ||
                        anchor.target ||
                        anchor.hasAttribute('download') ||
                        !anchor.closest('[data-knowledge-database]') ||
                        anchor.closest('[data-knowledge-peek]')
                    )
                        return;
                    const url = new URL(anchor.href);
                    if (
                        url.origin !== location.origin ||
                        url.search ||
                        url.hash
                    )
                        return;
                    const id = /^\/(?:admin\/)?knowledge\/([^/]+)$/.exec(
                        url.pathname,
                    )?.[1];
                    if (
                        !id ||
                        value.currentId === id ||
                        !value.rows.some(
                            (row) =>
                                row.id === id &&
                                row.kind === 'archive' &&
                                !row.isDatabase,
                        )
                    )
                        return;
                    event.preventDefault();
                    setOpened({ id, trigger: anchor, from: value.currentId });
                }}
            >
                {children}
            </div>
            {peek && <SidePeek key={peek.id} id={peek.id} onClose={close} />}
        </KnowledgeContext.Provider>
    );
}
