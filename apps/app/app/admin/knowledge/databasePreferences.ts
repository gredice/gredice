import type {
    KnowledgeDatabase,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { useEffect, useState } from 'react';

export function useDatabaseViews(
    db: KnowledgeDatabase,
    key: string,
    embedded: boolean,
    initialPersonal: KnowledgeView[],
    pin?: string,
    linkedView?: string,
) {
    const [active, setActive] = useState(embedded ? undefined : linkedView);
    const [linked, setLinked] = useState(!embedded && !!linkedView);
    const [drafts, setDrafts] = useState(new Map<string, KnowledgeView>());
    const [loaded, setLoaded] = useState(key);
    const [saved, setSaved] = useState<{
        key: string;
        views: KnowledgeView[];
        initial: KnowledgeView[];
    }>();
    // A server refresh (including a save on another device) supersedes
    // the local result of the previous mutation, without clearing drafts.
    const restored =
        saved?.key === key && saved.initial === initialPersonal
            ? saved.views
            : initialPersonal;
    const personal = new Map(restored.map((v) => [v.id, v]));

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const shared = embedded ? undefined : params.get('dbView');
        let previous: string | null = null;
        if (key) {
            try {
                previous = sessionStorage.getItem(`${key}:active`);
            } catch {}
        }
        setDrafts(new Map());
        setActive(shared || pin || previous || undefined);
        setLinked(!!shared);
        setLoaded(key);
        function onBack() {
            if (embedded) return;
            const id = new URLSearchParams(location.search).get('dbView');
            setActive(id || undefined);
            setLinked(!!id);
        }
        window.addEventListener('popstate', onBack);
        return () => window.removeEventListener('popstate', onBack);
    }, [key, embedded, pin]);

    const options = new Map(db.views.map((v) => [v.id, v]));
    const fallback = db.defaultView ?? db.views[0].id;
    const selected =
        (loaded === key ? active : undefined) ??
        pin ??
        restored.at(-1)?.id ??
        fallback;
    // Explicit links always open the shared version. Keep the personal
    // version reachable even if the database has just one tab.
    const fromLink = loaded === key && linked;
    const sharedId = options.has(selected) ? selected : fallback;
    for (const source of loaded === key ? [personal, drafts] : [personal])
        for (const [id, v] of source)
            if (!fromLink || id !== sharedId) options.set(id, v);
    const views = [...options.values()];
    const view =
        options.get(fromLink ? sharedId : selected) ??
        options.get(fallback) ??
        views[0];
    const draft = loaded === key && !fromLink ? drafts.get(view.id) : undefined;
    const mine = !fromLink && personal.has(view.id);
    const shared = db.views.some((v) => v.id === view.id);

    function select(
        id: string,
        publicView = db.views.some((v) => v.id === id) &&
            !personal.has(id) &&
            !drafts.has(id),
    ) {
        setLinked(publicView && !embedded);
        setActive(id);
        if (key) {
            try {
                // Only the active tab id belongs to this browser session.
                // All saved settings are scoped to the signed-in user on the server.
                sessionStorage.setItem(`${key}:active`, id);
            } catch {}
        }
        if (!embedded) {
            const url = new URL(location.href);
            if (publicView) url.searchParams.set('dbView', id);
            else url.searchParams.delete('dbView');
            if (url.href !== location.href) history.replaceState(null, '', url);
        }
    }
    function edit(next: KnowledgeView) {
        setLinked(false);
        setDrafts((previous) => new Map(previous).set(next.id, next));
        setActive(next.id);
    }
    function discard(id = view.id) {
        setDrafts((previous) => {
            const next = new Map(previous);
            next.delete(id);
            return next;
        });
    }
    return {
        views,
        view,
        draft,
        mine,
        shared,
        personal,
        select,
        edit,
        discard,
        updatePersonal: (views: KnowledgeView[]) =>
            setSaved({ key, views, initial: initialPersonal }),
    };
}
