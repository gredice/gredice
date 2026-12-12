import type { KnowledgeNotice } from '@gredice/storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { getKnowledgeInbox } from './actions';

export function useKnowledgeInbox(
    scope: string,
    request?: typeof getKnowledgeInbox,
) {
    const storageKey = `gredice:inbox:${scope}`;
    const [notices, setNotices] = useState<KnowledgeNotice[]>();
    const [read, setRead] = useState<Set<string>>(new Set());
    const [failed, setFailed] = useState(false);
    const [busy, setBusy] = useState(false);
    const generation = useRef(0);

    const refresh = useCallback(async () => {
        if (!request) return;
        const id = ++generation.current;
        setBusy(true);
        try {
            const next = await request();
            if (generation.current !== id) return;
            setNotices(next);
            setFailed(false);
        } catch {
            if (generation.current === id) {
                setNotices(undefined);
                setFailed(true);
            }
        } finally {
            if (generation.current === id) setBusy(false);
        }
    }, [request]);

    useEffect(() => {
        if (!request) return;
        function readLocal() {
            try {
                const keys: unknown = JSON.parse(
                    localStorage.getItem(storageKey) ?? '[]',
                );
                if (Array.isArray(keys))
                    setRead(
                        new Set(
                            keys.filter(
                                (id): id is string => typeof id === 'string',
                            ),
                        ),
                    );
            } catch {}
        }
        readLocal();
        function sync(e: StorageEvent) {
            if (e.key === storageKey) readLocal();
        }
        function active() {
            if (document.visibilityState === 'visible') void refresh();
        }
        void refresh();
        const timer = window.setInterval(active, 90000);
        window.addEventListener('storage', sync);
        document.addEventListener('visibilitychange', active);
        document.addEventListener('knowledge-discussion-change', active);
        return () => {
            generation.current++;
            window.clearInterval(timer);
            window.removeEventListener('storage', sync);
            document.removeEventListener('visibilitychange', active);
            document.removeEventListener('knowledge-discussion-change', active);
        };
    }, [request, refresh, storageKey]);

    function mark(keys: string[], seen = true) {
        const next = new Set(read);
        for (const key of keys)
            if (seen) next.add(key);
            else next.delete(key);
        setRead(next);
        try {
            // The browser stores opaque ids and version numbers only.
            localStorage.setItem(
                storageKey,
                JSON.stringify([...next].slice(-1500)),
            );
        } catch {}
    }
    const unread = notices?.filter((n) => !read.has(n.key)).length ?? 0;
    return { notices, read, unread, busy, mark, refresh, failed };
}
