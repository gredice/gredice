'use client';

import { GameNotice } from '@gredice/game/game-notice';
import { GameCandyButton, gameCardClassName } from '@gredice/game/game-pieces';
import { GameSelect } from '@gredice/game/game-select';
import type { GardenBlockGridPosition } from '@gredice/js/gardenBlocks';
import type { FarmCrops } from '@gredice/storage';
import { type FarmLayout, farmCellKey } from '@gredice/storage/farmLayout';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { saveLayout } from './actions';
import { FarmGardenGrid } from './FarmGardenGrid';
import {
    farmItems,
    farmPlants,
    farmPlot,
    isGround,
    isItemName,
    layoutFromGame,
    pieceLabel,
    placePiece,
    type Selection,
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
    const [selected, setSelected] = useState<Selection>();
    const [grid, setGrid] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    const dirty = layout !== savedLayout;
    const active = useMemo(() => new Set(activeIds), [activeIds]);
    const { cells, stacks, bedNumbers } = useMemo(
        () => farmPlot(layout),
        [layout],
    );
    const plants = useMemo(
        () => farmPlants(farm.id, layout, crops),
        [farm.id, layout, crops],
    );
    const piece = typeof selected === 'object' ? selected : undefined;
    const painting = typeof selected === 'string' && isGround(selected);
    useEffect(() => {
        if (!dirty) return;
        const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', prevent);
        return () => window.removeEventListener('beforeunload', prevent);
    }, [dirty]);

    function select(selection?: Selection) {
        setSelected(selection);
        setError('');
        setSaved(false);
    }
    function edit(next: FarmLayout | null) {
        if (!next) {
            setError(
                selected === 'Block_Water'
                    ? 'Vodu možeš staviti na slobodno polje ili ispod staze.'
                    : 'Nema dovoljno mjesta. Odaberi slobodno mjesto na farmi.',
            );
            return;
        }
        if (next !== layout) {
            setHistory([...history.slice(-49), layout]);
            setLayout(next);
        }
        select(painting ? selected : undefined);
    }
    function pick(position: GardenBlockGridPosition) {
        if (saving) return;
        const hit = cells[farmCellKey(position)];
        if (!selected) select(hit);
        else if (
            hit === selected &&
            hit.x === position.x &&
            hit.y === position.y
        )
            select();
        else edit(placePiece(layout, selected, position));
    }
    function undo() {
        const previous = history.at(-1);
        if (!previous) return;
        setLayout(previous);
        setHistory(history.slice(0, -1));
        select();
    }
    async function save() {
        setSaving(true);
        select();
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
    function selectBed(id: string) {
        const bed = layout.beds.find((bed) => bed.physicalId === id);
        select(bed);
    }

    function selectItem(name: string) {
        if (isItemName(name)) select(name);
    }

    const bedItems = layout.beds
        .toSorted((a, b) =>
            a.physicalId.localeCompare(b.physicalId, 'hr', { numeric: true }),
        )
        .map((bed) => ({
            value: bed.physicalId,
            label: pieceLabel(bed, active),
            empty: !active.has(bed.physicalId),
        }));
    const selectedName = piece
        ? pieceLabel(piece, active)
        : selected && typeof selected === 'string'
          ? farmItems[selected]
          : null;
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
                        disabled={saving}
                        onClick={() => {
                            setGrid(!grid);
                            select();
                        }}
                    >
                        {grid ? '3D' : 'Mreža'}
                    </GameCandyButton>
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
                {grid ? (
                    <FarmGardenGrid
                        layout={layout}
                        cells={cells}
                        activeIds={activeIds}
                        selected={piece}
                        onPick={pick}
                    />
                ) : (
                    <GardenLayoutViewer
                        farm={farm}
                        editor={{ beds: bedItems, labels: farmItems }}
                        disabled={saving}
                        stacks={stacks}
                        backgroundPalette={layout.backgroundPalette}
                        plants={plants}
                        bedNumbers={bedNumbers}
                        onChange={(snapshot, palette) => {
                            const next = layoutFromGame(
                                layout,
                                snapshot,
                                palette,
                            );
                            edit(next);
                            return next !== null;
                        }}
                        onUnavailable={() => {
                            setGrid(true);
                            setError(
                                '3D prikaz nije dostupan. Raspored možeš uređivati u mreži.',
                            );
                        }}
                    />
                )}
            </div>
            <footer
                className={cx(
                    'flex flex-wrap items-center justify-center gap-2',
                    (grid || selectedName || error) && [
                        gameCardClassName,
                        'p-2',
                    ],
                )}
            >
                {error && (
                    <GameNotice tone="ripe" role="alert" className="w-full">
                        {error}
                    </GameNotice>
                )}
                {selectedName ? (
                    <>
                        <p
                            className="min-w-0 break-words text-center text-sm max-sm:w-full"
                            role="status"
                        >
                            <strong>{selectedName}</strong> ·{' '}
                            {painting ? 'Odaberi polja' : 'Odaberi novo mjesto'}
                        </p>
                        {piece && (
                            <GameCandyButton
                                className="max-sm:px-2!"
                                tone="water"
                                disabled={saving}
                                onClick={() =>
                                    edit(placePiece(layout, piece, piece, true))
                                }
                            >
                                Okreni
                            </GameCandyButton>
                        )}
                        {piece && 'name' in piece && (
                            <GameCandyButton
                                className="max-sm:px-2!"
                                tone="ripe"
                                disabled={saving}
                                onClick={() =>
                                    edit({
                                        ...layout,
                                        surroundings:
                                            layout.surroundings.filter(
                                                (prop) => prop !== piece,
                                            ),
                                    })
                                }
                            >
                                Ukloni
                            </GameCandyButton>
                        )}
                        <GameCandyButton
                            className="max-sm:px-2!"
                            tone="cream"
                            onClick={() => select()}
                            disabled={saving}
                        >
                            {painting ? 'Gotovo' : 'Odustani'}
                        </GameCandyButton>
                    </>
                ) : (
                    <>
                        <p
                            className="w-full text-center text-sm tabular-nums md:w-auto"
                            role="status"
                        >
                            {saved
                                ? 'Spremljeno · '
                                : dirty
                                  ? 'Nespremljeno · '
                                  : ''}
                            {layout.beds.length
                                ? `Aktivne: ${active.size} · Prazne${grid ? ' ∅' : ''}: ${layout.beds.length - active.size}`
                                : 'Farma još nema gredica s oznakom.'}
                        </p>
                        {grid && bedItems.length > 0 && (
                            <GameSelect
                                aria-label="Odaberi gredicu"
                                className="min-w-0 flex-1 md:max-w-60"
                                items={bedItems}
                                placeholder="Gredice"
                                disabled={saving}
                                searchPlaceholder="Traži oznaku"
                                onValueChange={selectBed}
                            />
                        )}
                        {grid && (
                            <GameSelect
                                aria-label="Dodaj u okoliš"
                                className="min-w-0 flex-1 md:max-w-60"
                                items={Object.entries(farmItems).map(
                                    ([value, label]) => ({ value, label }),
                                )}
                                placeholder="Dodaj"
                                disabled={saving}
                                searchPlaceholder="Traži predmet ili podlogu"
                                onValueChange={selectItem}
                            />
                        )}
                    </>
                )}
            </footer>
        </div>
    );
}
