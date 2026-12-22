'use client';

import { GameNotice } from '@gredice/game/game-notice';
import { GameCandyButton } from '@gredice/game/game-pieces';
import { GameSelect } from '@gredice/game/game-select';
import type { FarmCrops } from '@gredice/storage';
import type { FarmLayout } from '@gredice/storage/farmLayout';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { saveLayout } from './actions';
import {
    farmItems,
    farmPlants,
    farmPlot,
    layoutFromGame,
} from './farmGardenModel';

const GardenLayoutViewer = dynamic(
    () =>
        import('@gredice/game/layout-viewer').then(
            (module) => module.GardenLayoutViewer,
        ),
    { ssr: false },
);

type Farm = { id: number; name: string; lat: number; lon: number };

export function FarmGarden({
    farm,
    farms,
    initial,
    activeIds,
    crops,
    onSave,
}: {
    farm: Farm;
    farms: Farm[];
    initial: FarmLayout;
    activeIds: string[];
    crops: FarmCrops;
    onSave: typeof saveLayout;
}) {
    const [layout, setLayout] = useState(initial);
    const [savedLayout, setSavedLayout] = useState(initial);
    const [history, setHistory] = useState<FarmLayout[]>([]);
    const [unavailable, setUnavailable] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    const dirty = layout !== savedLayout;
    const active = useMemo(() => new Set(activeIds), [activeIds]);
    const { stacks, bedNumbers } = useMemo(() => farmPlot(layout), [layout]);
    const plants = useMemo(
        () => farmPlants(farm.id, layout, crops),
        [farm.id, layout, crops],
    );
    useEffect(() => {
        if (!dirty) return;
        const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', prevent);
        return () => window.removeEventListener('beforeunload', prevent);
    }, [dirty]);

    function clearFeedback() {
        setError('');
        setSaved(false);
    }

    function edit(next: FarmLayout | null) {
        if (!next) {
            setError('Nema dovoljno mjesta. Odaberi slobodno mjesto na farmi.');
            return false;
        }
        setHistory([...history.slice(-49), layout]);
        setLayout(next);
        clearFeedback();
        return true;
    }
    function undo() {
        const previous = history.at(-1);
        if (!previous) return;
        setLayout(previous);
        setHistory(history.slice(0, -1));
        clearFeedback();
    }
    async function save() {
        setSaving(true);
        clearFeedback();
        try {
            const result = await onSave(farm.id, layout);
            if (result === 'saved') {
                const next = { ...layout, revision: layout.revision + 1 };
                setLayout(next);
                setSavedLayout(next);
                setHistory([]);
                setSaved(true);
            } else if (result === 'conflict') {
                setError(
                    'Raspored se promijenio. Ponovno učitaj stranicu prije uređivanja.',
                );
            } else if (result === 'forbidden') {
                setError('Nemaš pristup ovoj farmi.');
            } else {
                setError('Provjeri položaje gredica i predmeta.');
            }
        } catch {
            setError('Spremanje nije uspjelo. Pokušaj ponovno.');
        } finally {
            setSaving(false);
        }
    }
    const bedItems = layout.beds
        .toSorted((a, b) =>
            a.physicalId.localeCompare(b.physicalId, 'hr', { numeric: true }),
        )
        .map((bed) => ({
            value: bed.physicalId,
            label: `Gredica ${bed.physicalId}${active.has(bed.physicalId) ? '' : ' · prazna'}`,
            empty: !active.has(bed.physicalId),
        }));
    return (
        <div className="flex h-full flex-col gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3">
            <header className="flex flex-wrap items-center justify-between gap-2 max-sm:justify-center">
                <h1 className="sr-only">Raspored farme {farm.name}</h1>
                {farms.length > 1 ? (
                    <GameSelect
                        className="min-w-0 max-sm:w-full sm:max-w-60 sm:flex-1"
                        aria-label="Farma"
                        value={String(farm.id)}
                        items={farms.map((item) => ({
                            label: item.name,
                            value: String(item.id),
                        }))}
                        disabled={saving || dirty}
                        onValueChange={(id) =>
                            window.location.assign(`/garden?farmId=${id}`)
                        }
                    />
                ) : (
                    <strong className="min-w-0 truncate max-sm:w-full max-sm:text-center sm:flex-1">
                        {farm.name}
                    </strong>
                )}
                <div className="flex items-center gap-1">
                    <GameCandyButton
                        className="px-3!"
                        tone="cream"
                        disabled={!history.length || saving}
                        onClick={undo}
                    >
                        Poništi
                    </GameCandyButton>
                    <GameCandyButton
                        className="px-3!"
                        disabled={!dirty || saving}
                        onClick={save}
                    >
                        {saving ? 'Spremam…' : 'Spremi'}
                    </GameCandyButton>
                </div>
            </header>
            <div className="relative min-h-40 flex-1 overflow-hidden rounded-3xl bg-secondary">
                {unavailable ? (
                    <div className="flex h-full items-center justify-center p-4">
                        <GameNotice tone="ripe" role="alert">
                            3D prikaz farme nije dostupan. Uključi hardversko
                            ubrzanje u pregledniku ili pokušaj u drugom
                            pregledniku.
                        </GameNotice>
                    </div>
                ) : (
                    <GardenLayoutViewer
                        farm={farm}
                        editor={{ beds: bedItems, labels: farmItems }}
                        disabled={saving}
                        stacks={stacks}
                        backgroundPalette={layout.backgroundPalette}
                        plants={plants}
                        bedNumbers={bedNumbers}
                        onChange={(snapshot, palette) =>
                            edit(layoutFromGame(layout, snapshot, palette))
                        }
                        onUnavailable={() => setUnavailable(true)}
                    />
                )}
            </div>
            {error ? (
                <GameNotice tone="ripe" role="alert">
                    {error}
                </GameNotice>
            ) : (
                (saved || dirty || !layout.beds.length) && (
                    <p className="text-center text-sm" role="status">
                        {saved
                            ? 'Spremljeno'
                            : dirty
                              ? 'Nespremljeno'
                              : 'Farma još nema gredica s oznakom.'}
                    </p>
                )
            )}
        </div>
    );
}
