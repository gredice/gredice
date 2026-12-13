'use client';
import dynamic from 'next/dynamic';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { flushKnowledgeDrafts } from './knowledgeDrafts';
import { KnowledgeContext, type Workspace } from './knowledgeHooks';

const SidePeek = dynamic(
    () => import('./KnowledgePeek').then((m) => m.KnowledgePeek),
    { ssr: false },
);

function recordOrder(source: Element) {
    try {
        const ids: unknown = JSON.parse(
            source.getAttribute('data-record-order') ?? '[]',
        );
        if (Array.isArray(ids))
            return ids.filter((id): id is string => typeof id === 'string');
    } catch {}
    return [];
}

export function KnowledgeContextProvider({
    children,
    ...value
}: Workspace & { children: ReactNode }) {
    const [opened, setOpened] = useState<{
        id: string;
        trigger: HTMLElement;
        source: Element;
        from?: string;
    }>();
    const peek =
        opened &&
        value.currentId === opened.from &&
        value.rows.some((r) => r.id === opened.id)
            ? opened
            : undefined;
    const [order, setOrder] = useState<string[]>([]);
    const [wide, setWide] = useState(false);
    const [blocked, setBlocked] = useState(false);
    const pane = useRef<HTMLDivElement>(null);
    const switching = useRef(false);
    useEffect(() => {
        if (!value.mentionTarget || !value.currentId) return;
        const key = `member-${value.mentionTarget}`;
        const observer = new MutationObserver(reveal);
        function reveal() {
            const found = Array.from(
                document.querySelectorAll<HTMLElement>(
                    '[data-member-mention],a[href^="#member-"]',
                ),
            ).find(
                (el) =>
                    el.dataset.memberMention === key ||
                    el.getAttribute('href') === `#${key}`,
            );
            if (!found) return;
            observer.disconnect();
            found.scrollIntoView({ block: 'center' });
            found.classList.add(
                'bg-accent',
                'ring-2',
                'ring-primary',
                'rounded',
            );
        }
        observer.observe(document.body, { subtree: true, childList: true });
        reveal();
        const timer = window.setTimeout(() => observer.disconnect(), 8000);
        return () => {
            observer.disconnect();
            window.clearTimeout(timer);
        };
    }, [value.currentId, value.mentionTarget]);
    const source = peek?.source;
    useEffect(() => {
        if (!source) return;
        const update = () => setOrder(recordOrder(source));
        update();
        const observer = new MutationObserver(update);
        observer.observe(source, {
            attributes: true,
            attributeFilter: ['data-record-order'],
        });
        return () => observer.disconnect();
    }, [source]);
    function close() {
        setOpened(undefined);
        setBlocked(false);
        requestAnimationFrame(() =>
            peek?.trigger.focus({ preventScroll: true }),
        );
    }
    async function select(next: NonNullable<typeof opened>) {
        if (switching.current || peek?.id === next.id) return;
        if (pane.current) {
            switching.current = true;
            try {
                if (!(await flushKnowledgeDrafts(pane.current))) {
                    setBlocked(true);
                    return;
                }
            } finally {
                switching.current = false;
            }
        }
        setBlocked(false);
        // Keep a draft mounted even if the device rotates during editing.
        setWide(window.matchMedia('(min-width: 1024px)').matches);
        setOpened(next);
    }
    const position = peek ? order.indexOf(peek.id) : -1;
    return (
        <KnowledgeContext.Provider
            value={{ ...value, activeRecordId: peek?.id }}
        >
            <div
                className={
                    wide && peek
                        ? 'min-w-0 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,42%)] lg:items-start lg:gap-4'
                        : 'min-w-0'
                }
            >
                <div
                    className="min-w-0"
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
                        const database = anchor?.closest('[data-record-order]');
                        if (
                            !anchor ||
                            !database ||
                            anchor.target ||
                            anchor.hasAttribute('download')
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
                        void select({
                            id,
                            trigger: anchor,
                            from: value.currentId,
                            source: database,
                        });
                    }}
                >
                    {children}
                </div>
                {peek && (
                    <KnowledgeContext.Provider
                        value={{
                            ...value,
                            activeRecordId: peek.id,
                            currentId: peek.id,
                        }}
                    >
                        <SidePeek
                            key={peek.id}
                            id={peek.id}
                            onClose={close}
                            wide={wide}
                            panelRef={pane}
                            blocked={blocked}
                            position={position}
                            count={order.length}
                            onStep={(step) => {
                                const id = order[position + step];
                                if (position >= 0 && id) {
                                    const trigger = Array.from(
                                        peek.source.querySelectorAll('a'),
                                    ).find((a) =>
                                        a.pathname.endsWith(`/${id}`),
                                    );
                                    void select({
                                        ...peek,
                                        id,
                                        trigger: trigger ?? peek.trigger,
                                    });
                                }
                            }}
                        />
                    </KnowledgeContext.Provider>
                )}
            </div>
        </KnowledgeContext.Provider>
    );
}
