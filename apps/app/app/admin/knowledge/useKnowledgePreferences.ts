import { useEffect, useState } from 'react';
import type { Summary } from './knowledgeModel';

type Preferences = {
    collapsed: boolean;
    width: number;
    favorites: string[];
    visits: string[];
};

const defaults: Preferences = {
    collapsed: false,
    width: 264,
    favorites: [],
    visits: [],
};

function remember(key: string, value: Preferences) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Browser storage may be disabled. The workspace still works in memory.
    }
}

export function useKnowledgePreferences(
    scope: string,
    rows: Summary[],
    selected?: string,
) {
    const key = `gredice:knowledge:${scope}`;
    const [saved, setSaved] = useState<{ key: string; value: Preferences }>();
    const preferences = saved?.key === key ? saved.value : defaults;
    useEffect(() => {
        // Persist only opaque identifiers. Resolve titles against the current
        // access-checked section on each visit, including after a revocation.
        const visible = new Set(
            rows.filter((row) => !row.trashedAt).map((row) => row.id),
        );
        const ids = (input: unknown) =>
            Array.isArray(input)
                ? Array.from(
                      new Set(
                          input.filter(
                              (id): id is string =>
                                  typeof id === 'string' && visible.has(id),
                          ),
                      ),
                  )
                : [];
        const value = { ...defaults };
        try {
            const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
            if (raw) {
                value.collapsed = raw.collapsed === true;
                if (Number.isInteger(raw.width))
                    value.width = Math.max(216, Math.min(420, raw.width));
                value.favorites = ids(raw.favorites);
                value.visits = ids(raw.visits);
            }
        } catch {}
        if (selected && visible.has(selected))
            value.visits = [
                selected,
                ...value.visits.filter((id) => id !== selected),
            ].slice(0, 6);
        setSaved({ key, value });
        remember(key, value);
    }, [key, rows, selected]);

    function update(changes: Partial<Preferences>) {
        const value = { ...preferences, ...changes };
        setSaved({ key, value });
        remember(key, value);
    }
    function toggleFavorite(id: string) {
        const { favorites } = preferences;
        update({
            favorites: favorites.includes(id)
                ? favorites.filter((v) => v !== id)
                : [id, ...favorites],
        });
    }
    return { ...preferences, update, toggleFavorite };
}
