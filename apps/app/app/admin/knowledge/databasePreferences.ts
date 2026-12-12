import {
    type KnowledgeDatabase,
    type KnowledgeView,
    knowledgeViewSchema,
} from '@gredice/storage/knowledge';
import { useEffect, useState } from 'react';
import { ruleCount } from './databaseRules';

function readViews(key: string) {
    const views = new Map<string, KnowledgeView>();
    if (!key) return views;
    try {
        const raw = sessionStorage.getItem(key);
        if (!raw || raw.length > 250000) return views;
        const parsed = knowledgeViewSchema
            .array()
            .max(40)
            .safeParse(JSON.parse(raw));
        if (parsed.success)
            for (const view of parsed.data)
                if (ruleCount(view) <= 20) views.set(view.id, view);
    } catch {
        // Private browsing can block persistence.
    }
    return views;
}

export function useDatabaseViews(
    db: KnowledgeDatabase,
    key: string,
    embedded: boolean,
    pin?: string,
) {
    const [active, setActive] = useState<string>();
    const [linked, setLinked] = useState(false);
    const [personal, setPersonal] = useState(new Map<string, KnowledgeView>());
    const [drafts, setDrafts] = useState(new Map<string, KnowledgeView>());
    const [loaded, setLoaded] = useState(key);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const shared = embedded ? undefined : params.get('dbView');
        let previous: string | null = null;
        if (key) {
            try {
                previous = sessionStorage.getItem(`${key}:active`);
            } catch {}
        }
        setPersonal(readViews(key));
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
        loaded === key ? (active ?? pin ?? fallback) : (pin ?? fallback);
    // Following an explicit URL must reproduce the shared view, even when
    // this browser has saved private filters for the very same view.
    const fromLink = loaded === key && linked;
    const sharedId = options.has(selected) ? selected : fallback;
    if (loaded === key) {
        for (const source of [personal, drafts])
            for (const [id, v] of source)
                if (!fromLink || id !== sharedId) options.set(id, v);
    }
    const views = [...options.values()];
    const view =
        options.get(fromLink ? sharedId : selected) ??
        options.get(fallback) ??
        views[0];
    const local = loaded === key && !fromLink;
    const draft = local ? drafts.get(view.id) : undefined;
    const mine = local && personal.has(view.id);
    const shared = db.views.some((v) => v.id === view.id);

    function select(
        id: string,
        publicView = db.views.some((v) => v.id === id) &&
            !personal.has(id) &&
            !drafts.has(id),
    ) {
        setLinked(false);
        setActive(id);
        if (key) {
            try {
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
    function persist(next: Map<string, KnowledgeView>) {
        setPersonal(next);
        if (!key) return false;
        try {
            const raw = JSON.stringify(Array.from(next.values()));
            if (raw.length > 250000) return false;
            sessionStorage.setItem(key, raw);
            return true;
        } catch {
            return false;
        }
    }
    function discard(id = view.id) {
        setDrafts((previous) => {
            const next = new Map(previous);
            next.delete(id);
            return next;
        });
    }
    function clear(id = view.id) {
        discard(id);
        const next = new Map(personal);
        if (next.delete(id)) persist(next);
    }
    function savePersonal(next: KnowledgeView) {
        discard(next.id);
        select(next.id, false);
        return persist(new Map(personal).set(next.id, next));
    }
    return {
        views,
        view,
        draft,
        mine,
        shared,
        select,
        edit,
        discard,
        clear,
        savePersonal,
    };
}
