'use client';
import { Button } from '@gredice/ui/Button';
import {
    type ReactNode,
    useEffect,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    type LoadKnowledgeNavigation,
    useAdminNavPanel,
} from './AdminNavPanelContext';

function subscribe(notify: () => void) {
    const media = window.matchMedia('(min-width: 768px)');
    media.addEventListener('change', notify);
    return () => media.removeEventListener('change', notify);
}
function desktop() {
    return window.matchMedia('(min-width: 768px)').matches;
}

function Preview({
    load,
    fallback,
}: {
    load: LoadKnowledgeNavigation;
    fallback: ReactNode;
}) {
    const [preview, setPreview] = useState<ReactNode>();
    const [attempt, retry] = useState(0);
    const [failed, setFailed] = useState<number>();
    useEffect(() => {
        let active = true;
        void load()
            .then((result) => {
                if (active) setPreview(result);
            })
            .catch(() => {
                if (active) setFailed(attempt);
            });
        return () => {
            active = false;
        };
    }, [load, attempt]);
    if (failed === attempt)
        return (
            <>
                {fallback}
                <div role="alert" className="space-y-2 px-2 py-3 text-sm">
                    <p>Stranice nije moguće učitati.</p>
                    <Button
                        size="sm"
                        variant="outlined"
                        onClick={() => retry((n) => n + 1)}
                    >
                        Pokušaj ponovno
                    </Button>
                </div>
            </>
        );
    return preview === undefined ? (
        <p role="status" className="p-2 text-sm text-muted-foreground">
            Učitavanje stranica…
        </p>
    ) : (
        (preview ?? fallback)
    );
}

export function KnowledgeNavPanel({
    drawer,
    open,
    current,
    onItemClick,
    children,
}: {
    drawer: boolean;
    open: boolean;
    current: boolean;
    onItemClick?: () => void;
    children: ReactNode;
}) {
    const panel = useAdminNavPanel();
    const wide = useSyncExternalStore(subscribe, desktop, () => false);
    // The CSS-hidden desktop sidebar must never mount a second page tree
    // or request a preview while the mobile drawer is in use.
    if (!drawer && !wide) return null;
    const active = current && panel?.content;
    return (
        <div
            className="ph-no-capture flex h-full min-w-0 flex-col"
            onClickCapture={(event) => {
                if (
                    event.button === 0 &&
                    !event.defaultPrevented &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.altKey &&
                    !event.shiftKey &&
                    event.target instanceof Element &&
                    event.target.closest('a[href]')
                )
                    onItemClick?.();
            }}
        >
            {!current && open && panel?.load ? (
                <div className="min-h-0 flex-1">
                    <Preview load={panel.load} fallback={children} />
                </div>
            ) : (
                active || children
            )}
        </div>
    );
}
