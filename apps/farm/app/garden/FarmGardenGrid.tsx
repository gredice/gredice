import { GameCandyButton } from '@gredice/game/game-pieces';
import type { GardenBlockGridPosition } from '@gredice/js/gardenBlocks';
import {
    type FarmLayout,
    type FarmPiece,
    farmBounds,
    farmCellKey,
    farmPieceCells,
} from '@gredice/storage/farmLayout';
import { useLayoutEffect, useRef } from 'react';
import { farmBlockLabel, pieceLabel } from './farmGardenModel';

export function FarmGardenGrid({
    layout,
    activeIds,
    cells,
    selected,
    onPick,
}: {
    layout: FarmLayout;
    activeIds: string[];
    cells: Record<string, FarmPiece>;
    selected?: FarmPiece;
    onPick: (position: GardenBlockGridPosition) => void;
}) {
    const active = new Set(activeIds);
    const root = useRef<HTMLDivElement>(null);
    const { minX, maxX, minY, maxY } = farmBounds(layout);
    useLayoutEffect(() => {
        const grid = root.current;
        if (grid) {
            grid.scrollTop = grid.scrollHeight;
            grid.scrollLeft = (grid.scrollWidth - grid.clientWidth) / 2;
        }
    }, []);
    useLayoutEffect(() => {
        const grid = root.current;
        if (!grid) return;
        if (selected)
            grid.querySelector('[aria-pressed=true]')?.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
            });
    }, [selected]);

    const ground = new Map(
        layout.terrain?.map((tile) => [
            farmCellKey(tile),
            farmBlockLabel(tile.name),
        ]),
    );
    const tiles = [];
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const key = farmCellKey({ x, y });
            const piece = cells[key];
            if (piece && (piece.x !== x || piece.y !== y)) continue;
            const last = piece && farmPieceCells(piece).at(-1);
            const surface = ground.get(key);
            const label = piece
                ? pieceLabel(piece, active)
                : (surface ?? 'Slobodno mjesto');
            const isBed = piece && 'physicalId' in piece;
            tiles.push(
                <GameCandyButton
                    key={key}
                    className="whitespace-normal! break-all px-1! text-xs!"
                    tone={
                        piece && piece === selected
                            ? 'carrot'
                            : isBed && active.has(piece.physicalId)
                              ? 'grass'
                              : piece && !isBed
                                ? 'water'
                                : 'cream'
                    }
                    aria-label={`${label}, stupac ${x - minX + 1}, redak ${maxY - y + 1}`}
                    aria-pressed={Boolean(piece && piece === selected)}
                    style={{
                        gridRow: `${y - minY + 1} / span ${(last?.y ?? y) - y + 1}`,
                        gridColumn: `${x - minX + 1} / span ${(last?.x ?? x) - x + 1}`,
                    }}
                    onClick={() => onPick({ x, y })}
                >
                    {isBed
                        ? `${piece.physicalId}${active.has(piece.physicalId) ? '' : ' ∅'}`
                        : piece
                          ? label
                          : (surface ?? '+')}
                </GameCandyButton>,
            );
        }
    }
    return (
        <div ref={root} className="h-full overflow-auto bg-secondary p-2">
            <div
                className="mx-auto grid max-w-3xl auto-rows-[minmax(3rem,auto)] gap-1"
                style={{
                    gridTemplateColumns: `repeat(${maxX - minX + 1},minmax(4.5rem,1fr))`,
                }}
            >
                {tiles}
            </div>
        </div>
    );
}
