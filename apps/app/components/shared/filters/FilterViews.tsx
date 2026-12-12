'use client';

import { Button } from '@gredice/ui/Button';
import { Bookmark, Delete, Link } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { useEffect, useState } from 'react';
import { type FilterView, sameValues } from './filterQuery';

type SavedView = FilterView & { id: string };

export function FilterViews({
    path,
    presets,
    values,
    onSelect,
    canSave,
}: {
    path: string;
    presets: FilterView[];
    values: Record<string, string>;
    onSelect: (view: FilterView) => boolean;
    canSave: boolean;
}) {
    const [saved, setSaved] = useState<SavedView[]>([]);
    const [reload, setReload] = useState(0);
    const [loadError, setLoadError] = useState(false);
    const [selected, setSelected] = useState<FilterView>();
    const [unavailable, setUnavailable] = useState<FilterView>();
    const [deleting, setDeleting] = useState<FilterView>();
    const [mode, setMode] = useState<'create' | 'delete'>();
    const [name, setName] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [includeSearch, setIncludeSearch] = useState(false);
    const url = `/api/admin/filter-views?path=${encodeURIComponent(path)}`;
    useEffect(() => {
        const controller = new AbortController();
        fetch(reload ? `${url}&refresh=${reload}` : url, {
            signal: controller.signal,
            cache: 'no-store',
        })
            .then(async (response) => {
                if (!response.ok) throw new Error();
                const views: SavedView[] = await response.json();
                if (!controller.signal.aborted) {
                    setSaved(views);
                    setLoadError(false);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) setLoadError(true);
            });
        return () => controller.abort();
    }, [url, reload]);

    useEffect(() => {
        function restore() {
            setSelected(undefined);
            setUnavailable(undefined);
            setMode(undefined);
            setMessage('');
        }
        window.addEventListener('popstate', restore);
        return () => window.removeEventListener('popstate', restore);
    }, []);
    const views = [...presets, ...saved];
    const current =
        selected ?? views.find((view) => sameValues(view.values, values));
    const dirty = current && !sameValues(current.values, values);
    const selectedIndex = current
        ? views.findIndex(
              (view) => view.name === current.name && current.id === view.id,
          )
        : -1;
    function open(view: FilterView) {
        if (!onSelect(view)) {
            setUnavailable(view);
            setMessage(
                'Prikaz sadrži nepodržane filtre. Odaberite drugi prikaz.',
            );
            return;
        }
        setSelected(view);
        setUnavailable(undefined);
        setMessage('');
    }

    function confirmDelete(view: FilterView) {
        setDeleting(view);
        setMode('delete');
        setMessage('');
    }

    async function share() {
        const params = new URLSearchParams(values);
        try {
            await navigator.clipboard.writeText(
                window.location.origin +
                    path +
                    (params.size ? `?${params}` : ''),
            );
            setMessage('Poveznica je kopirana.');
        } catch {
            setMessage('Kopiranje nije uspjelo. Pokušajte ponovno.');
        }
    }

    async function submit() {
        const stored = { ...values };
        if (!includeSearch) {
            delete stored.q;
            delete stored.triggerEventType;
        }
        setBusy(true);
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    mode === 'delete'
                        ? { action: 'delete', id: deleting?.id }
                        : {
                              action: 'create',
                              name: name.trim(),
                              values: stored,
                          },
                ),
            });
            if (response.status === 409) {
                setMessage('Prikaz s tim nazivom već postoji.');
                return;
            }
            if (!response.ok) throw new Error();
            if (mode === 'delete') {
                setSaved((items) =>
                    items.filter((item) => item.id !== deleting?.id),
                );
                if (current?.id === deleting?.id) setSelected(undefined);
                setUnavailable(undefined);
            } else {
                const created: SavedView = await response.json();
                setSaved((items) => [...items, created]);
                setSelected(created);
            }
            setMode(undefined);
            setName('');
            setMessage('');
            setReload((previous) => previous + 1);
        } catch {
            setMessage('Promjena nije spremljena. Pokušajte ponovno.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {views.length > 0 && (
                <>
                    <div className="hidden min-w-0 flex-wrap items-center gap-1 md:flex">
                        {views.map((view, index) => (
                            <button
                                type="button"
                                className="max-w-52 truncate rounded-md px-2 py-1.5 hover:bg-muted aria-pressed:bg-muted aria-pressed:font-medium"
                                key={view.id ?? view.name}
                                aria-pressed={selectedIndex === index}
                                onClick={() => open(view)}
                            >
                                {view.name}
                            </button>
                        ))}
                    </div>
                    <select
                        className="max-w-full rounded-lg border bg-background p-2 md:hidden"
                        aria-label="Odaberi prikaz"
                        value={selectedIndex}
                        onChange={(event) =>
                            open(views[Number(event.target.value)])
                        }
                    >
                        <option value={-1} disabled>
                            Prikazi
                        </option>
                        {views.map((view, index) => (
                            <option key={view.id ?? view.name} value={index}>
                                {view.name}
                            </option>
                        ))}
                    </select>
                </>
            )}
            {dirty && (
                <button
                    type="button"
                    className="py-2 text-primary hover:underline"
                    onClick={() => open(current)}
                >
                    Vrati prikaz
                </button>
            )}
            {current?.id && (
                <button
                    type="button"
                    aria-label="Izbriši prikaz"
                    className="rounded p-2 hover:bg-muted"
                    onClick={() => confirmDelete(current)}
                >
                    <Delete className="size-4" />
                </button>
            )}
            <button
                type="button"
                disabled={!canSave}
                className="inline-flex items-center gap-1 py-2 text-muted-foreground hover:text-foreground disabled:opacity-50"
                onClick={() => {
                    setMode('create');
                    setIncludeSearch(false);
                    setMessage('');
                }}
            >
                <Bookmark className="size-4" />
                Spremi kao…
            </button>
            <button
                type="button"
                aria-label="Kopiraj poveznicu s filtrima"
                className="rounded p-2 text-muted-foreground hover:bg-muted"
                onClick={share}
            >
                <Link className="size-4" />
            </button>
            {loadError && (
                <button
                    type="button"
                    className="text-xs underline"
                    onClick={() => setReload(reload + 1)}
                >
                    Ponovno učitaj moje prikaze
                </button>
            )}
            {unavailable?.id && !mode && (
                <button
                    type="button"
                    className="text-sm underline"
                    onClick={() => confirmDelete(unavailable)}
                >
                    Izbriši nedostupni prikaz „{unavailable.name}”
                </button>
            )}
            {!mode && message && (
                <span aria-live="polite" className="text-xs">
                    {message}
                </span>
            )}
            <Modal
                open={!!mode}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setMode(undefined);
                        setMessage('');
                    }
                }}
                title={
                    mode === 'delete'
                        ? 'Izbriši prikaz'
                        : 'Spremi kao novi prikaz'
                }
            >
                <form
                    className="space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void submit();
                    }}
                >
                    {mode === 'delete' ? (
                        <p>Izbrisati prikaz „{deleting?.name}”?</p>
                    ) : (
                        <>
                            <label className="block text-sm">
                                Naziv osobnog prikaza
                                <input
                                    required
                                    maxLength={64}
                                    className="mt-2 block w-full rounded-lg border bg-background p-2.5"
                                    value={name}
                                    onChange={(event) =>
                                        setName(event.target.value)
                                    }
                                />
                            </label>
                            {(values.q || values.triggerEventType) && (
                                <label className="flex items-center gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={includeSearch}
                                        onChange={(event) =>
                                            setIncludeSearch(
                                                event.target.checked,
                                            )
                                        }
                                    />
                                    Spremi i pretragu
                                </label>
                            )}
                            <p className="text-sm text-muted-foreground">
                                Prikaz je vidljiv samo vama. Relativna razdoblja
                                prate današnji datum.
                            </p>
                        </>
                    )}
                    {message && (
                        <p role="alert" className="text-sm text-destructive">
                            {message}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="plain"
                            disabled={busy}
                            onClick={() => {
                                setMode(undefined);
                                setMessage('');
                            }}
                        >
                            Odustani
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                busy || (mode === 'create' && !name.trim())
                            }
                        >
                            {mode === 'delete' ? 'Izbriši' : 'Spremi'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
