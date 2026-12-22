import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { useControlledSandbox } from '../controlledSandbox';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { GameInput } from '../shared-ui/game-pieces/GameInput';
import { GameCandyButton } from '../shared-ui/game-pieces/GamePieces';
import { useGameStateStore } from '../useGameState';
import {
    type HudDragOptions,
    useHudEntityDragPlacement,
} from './useHudEntityDragPlacement';

export type LayoutEditor = {
    beds: { value: string; label: string; empty: boolean }[];
    onSelectBed?: (id: string) => void;
    labels?: Readonly<Record<string, string>>;
};

const bedPrefix = 'Raised_Bed:';
export function draggedBedNumber(name: string | undefined) {
    return name?.startsWith(bedPrefix)
        ? name.slice(bedPrefix.length)
        : undefined;
}

type LayoutPickerProps = {
    editor: LayoutEditor;
    onClose: () => void;
    dragOptions: HudDragOptions;
};

function LayoutBedButton({
    bed,
    editor,
    onClose,
    dragOptions,
}: LayoutPickerProps & { bed: LayoutEditor['beds'][number] }) {
    const { className, ...drag } = useHudEntityDragPlacement({
        ...dragOptions,
        blockName: bedPrefix + bed.value,
        enabled: true,
    });
    return (
        <GameCandyButton
            {...drag}
            className={cx(
                'min-w-0! break-all px-1! tabular-nums data-[active=true]:ring-2',
                className,
            )}
            aria-label={bed.label}
            title={bed.label}
            tone={bed.empty ? 'cream' : 'grass'}
            onClick={() => {
                onClose();
                editor.onSelectBed?.(bed.value);
            }}
        >
            {bed.value}
            {bed.empty ? ' ∅' : ''}
        </GameCandyButton>
    );
}

export function LayoutBedPicker({
    editor,
    onClose,
    dragOptions,
}: LayoutPickerProps) {
    const layout = useControlledSandbox();
    const store = useGameStateStore();
    const { data: garden } = useCurrentGarden();
    const [search, setSearch] = useState('');
    const selectBed = (number: string) => {
        if (!layout) return editor.onSelectBed?.(number);
        for (const stack of garden?.stacks ?? []) {
            const block = stack.blocks.find(
                (b) => layout.bedNumbers.get(b.id) === number,
            );
            if (!block) continue;
            const state = store.getState();
            state.gameCamera?.focus({
                ...stack.position,
                y: layout.floorHeight,
            });
            state.openBlockOptions({
                blockId: block.id,
                blockName: block.name,
                pointerType: 'mouse',
            });
            return;
        }
    };
    const query = search.trim().toLocaleLowerCase('hr');
    const beds = editor.beds.filter((bed) =>
        bed.label.toLocaleLowerCase('hr').includes(query),
    );
    return (
        <div className="flex min-h-0 flex-col gap-2 md:w-80">
            <GameInput
                type="search"
                aria-label="Traži oznaku"
                placeholder="Traži oznaku"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
            />
            <div
                ref={dragOptions.pickerScrollRef}
                className="grid min-h-0 grid-cols-4 gap-1.5 overflow-y-auto overscroll-contain p-1"
                data-items-picker-scroll
            >
                {beds.map((bed) => (
                    <LayoutBedButton
                        key={bed.value}
                        bed={bed}
                        editor={{ ...editor, onSelectBed: selectBed }}
                        onClose={onClose}
                        dragOptions={dragOptions}
                    />
                ))}
                {!beds.length && (
                    <p className="col-span-full py-3 text-center text-sm">
                        Nema gredica za prikaz.
                    </p>
                )}
            </div>
        </div>
    );
}
