'use client';

import { useQuery } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import {
    createContext,
    lazy,
    type PropsWithChildren,
    Suspense,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import { KnownPages } from '../../../src/KnownPages';
import {
    maxTrackedPosts,
    type SocialPostProgress,
} from '../../../src/social/socialPublishingProgress';
import type { retrySocialPostAction } from '../../(actions)/socialPublishActions';

const pollingLimit = 10 * 60_000;
const ProgressPanel = lazy(() => import('./SocialPublishingProgressPanel'));

type Tracking = {
    ids: number[];
    initial: SocialPostProgress[];
    started: number;
};

const PublishingContext = createContext<{
    track: (posts: SocialPostProgress[]) => void;
    retry: (post: SocialPostProgress) => Promise<string | undefined>;
    pending: Set<number>;
} | null>(null);

export function useSocialPublishing() {
    return useContext(PublishingContext);
}

function restore(key: string): number[] {
    try {
        const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
        if (
            Array.isArray(ids) &&
            ids.length <= maxTrackedPosts &&
            ids.every(
                (id) => Number.isSafeInteger(id) && id > 0 && id <= 2147483647,
            )
        )
            return [...new Set<number>(ids)];
    } catch {
        // Storage can be disabled. Delivery is independent of the browser.
    }
    return [];
}

async function loadProgress(
    ids: number[],
    signal: AbortSignal,
): Promise<SocialPostProgress[]> {
    const params = new URLSearchParams();
    for (const id of ids) params.append('id', String(id));
    const response = await fetch(`/api/social-publishing/progress?${params}`, {
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok) throw new Error('Status nije dostupan.');
    const posts: SocialPostProgress[] = await response.json();
    if (posts.length !== ids.length)
        throw new Error('Nedostaje status objave.');
    return posts.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

function active(post: SocialPostProgress) {
    return (
        post.status === 'queued' ||
        (post.status === 'submitting' && !post.mediaProcessing) ||
        (post.status === 'scheduled' &&
            post.scheduledAt !== null &&
            post.scheduledAt <= Date.now())
    );
}

export function SocialPublishingProvider({
    userId,
    retryAction,
    children,
}: PropsWithChildren<{
    userId: string;
    retryAction: typeof retrySocialPostAction;
}>) {
    const key = `social-publishing:${userId}`;
    const [tracking, setTracking] = useState<Tracking | null>(null);
    const [pending, setPending] = useState(new Set<number>());
    const lock = useRef(new Set<number>());
    // Different retries and submissions may finish in a different order than
    // they started. Merge against the latest selection, not the click's render.
    const selection = useRef<number[]>([]);
    const snapshots = useRef<SocialPostProgress[]>([]);
    const feedChanged = useRef(false);
    const router = useRouter();
    const pathname = usePathname();
    const showingPosts =
        pathname === KnownPages.SocialPublishing ||
        pathname === KnownPages.SocialPlanner;

    useEffect(() => {
        const ids = restore(key);
        selection.current = ids;
        if (ids.length) setTracking({ ids, initial: [], started: Date.now() });
    }, [key]);

    const ids = tracking?.ids ?? [];
    const query = useQuery({
        queryKey: [key, ids, tracking?.started],
        enabled: !!ids.length,
        queryFn: ({ signal }) => loadProgress(ids, signal),
        initialData: tracking?.initial.length ? tracking.initial : undefined,
        gcTime: 0,
        retry: 1,
        refetchInterval: ({ state }) => {
            if (!tracking || state.status === 'error' || !state.data)
                return false;
            const now = Date.now();
            const elapsed = now - tracking.started;
            if (state.data.some(active) && elapsed < pollingLimit)
                return elapsed < 60_000 ? 2000 : 10_000;
            // Wait for the worker's deadline. A delayed or offline dispatcher
            // gets a bounded grace period, never an indefinite polling loop.
            const next = Math.min(
                ...state.data.flatMap(({ nextCheckAt }) =>
                    nextCheckAt && nextCheckAt > now - 180_000
                        ? [nextCheckAt]
                        : [],
                ),
            );
            return Number.isFinite(next)
                ? Math.max(30_000, next - now + 10_000)
                : false;
        },
    });
    const posts = query.data ?? [];
    useEffect(() => {
        if (query.data) {
            if (
                query.data.some((post) =>
                    snapshots.current.some(
                        (old) =>
                            old.id === post.id &&
                            (old.status !== post.status ||
                                old.nextCheckAt !== post.nextCheckAt ||
                                old.mediaProcessing !== post.mediaProcessing ||
                                old.retryVersion !== post.retryVersion),
                    ),
                )
            )
                feedChanged.current = true;
            snapshots.current = query.data;
        }
        if (feedChanged.current && showingPosts) {
            feedChanged.current = false;
            router.refresh();
        }
    }, [query.data, showingPosts, router]);

    function watch(nextIds: number[], initial: SocialPostProgress[]) {
        const ids = [...new Set(nextIds)].slice(0, maxTrackedPosts);
        selection.current = ids;
        snapshots.current = initial;
        try {
            if (ids.length) sessionStorage.setItem(key, JSON.stringify(ids));
            else sessionStorage.removeItem(key);
        } catch {
            // Keep the live panel usable without browser storage.
        }
        setTracking(ids.length ? { ids, initial, started: Date.now() } : null);
    }

    function track(accepted: SocialPostProgress[]) {
        const added = new Set(accepted.map((post) => post.id));
        // A retry keeps its siblings in view. Start a fresh summary for
        // a new batch once all previous deliveries have finished.
        const keepPrevious =
            snapshots.current.length < selection.current.length ||
            snapshots.current.some(
                (post) =>
                    active(post) || !!post.nextCheckAt || added.has(post.id),
            );
        const retained = keepPrevious
            ? snapshots.current.filter((post) => !added.has(post.id))
            : [];
        watch(
            keepPrevious ? [...added, ...selection.current] : [...added],
            [...accepted, ...retained].slice(0, maxTrackedPosts),
        );
    }

    async function retry(post: SocialPostProgress) {
        const { id, retryVersion } = post;
        if (retryVersion === null || lock.current.has(id)) return;
        lock.current.add(id);
        setPending(new Set(lock.current));
        try {
            const result = await retryAction({ id, version: retryVersion });
            if (result.progress) track(result.progress);
            else {
                if (selection.current.includes(id)) void query.refetch();
                else if (showingPosts) router.refresh();
                return result.message;
            }
        } catch {
            // The requeue may already have committed. Read back, never replay.
            feedChanged.current = true;
            watch([id, ...selection.current], []);
            return 'Ponovno slanje nije potvrđeno. Provjeri status objave.';
        } finally {
            lock.current.delete(id);
            setPending(new Set(lock.current));
        }
    }

    return (
        <PublishingContext.Provider value={{ track, retry, pending }}>
            {children}
            {tracking && (
                <Suspense>
                    <ProgressPanel
                        key={tracking.started}
                        posts={posts}
                        remaining={posts.filter(active).length}
                        error={query.isError || query.fetchStatus === 'paused'}
                        delayed={
                            query.dataUpdatedAt - tracking.started >=
                            pollingLimit
                        }
                        refreshing={query.isFetching}
                        onRefresh={() => void query.refetch()}
                        onDismiss={() => watch([], [])}
                    />
                </Suspense>
            )}
        </PublishingContext.Provider>
    );
}
