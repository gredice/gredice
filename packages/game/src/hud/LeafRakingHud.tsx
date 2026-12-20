import { GameLeafIcon } from '@gredice/ui/GameIcons';
import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { getLeafRakingTargets } from '../cosmeticLeafRaking/leafRaking';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import {
    gameHoverWiggleClassName,
    gamePopCardClassName,
} from '../shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallion,
    gameCardClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { HudControlButton } from './components/HudControlButton';

export function LeafRakingHud() {
    const { data: garden } = useCurrentGarden();
    const controller = useGameState((state) => state.cosmeticLeafRaking);
    const selected = useGameState((state) => state.closeupBlock);
    const dragging = useGameState((state) =>
        Boolean(
            state.activeDragPreview ||
                state.pickupBlock ||
                state.hudPlacementDrag,
        ),
    );
    const snapshot = useSyncExternalStore(
        controller.subscribe,
        controller.getSnapshot,
        controller.getSnapshot,
    );
    const [targetId, setTargetId] = useState('');
    const [sound, setSound] = useState(false);
    const [error, setError] = useState(false);
    const labelId = useId();
    const targets = getLeafRakingTargets(garden?.stacks ?? []);
    const currentTarget =
        targets.find((target) => target.id === targetId) ?? targets[0];
    useEffect(() => {
        if (
            selected &&
            getLeafRakingTargets(garden?.stacks ?? []).some(
                (target) => target.id === selected.id,
            )
        )
            setTargetId(selected.id);
        setError(false);
    }, [selected, garden]);
    if (!currentTarget) return null;
    return (
        <Popper
            className="w-auto border-0 bg-transparent p-0 shadow-none"
            side="top"
            sideOffset={12}
            trigger={
                <HudControlButton
                    icon={<GameLeafIcon className={gameHoverWiggleClassName} />}
                    label="Ukrasno jesensko lišće"
                />
            }
        >
            <section
                aria-label="Ukrasno jesensko lišće"
                className={cx(
                    'pointer-events-auto w-60 max-w-[calc(100vw-1rem)] space-y-3 p-3 text-sm',
                    gameCardClassName,
                    // Grows up out of the leaf button under it.
                    gamePopCardClassName,
                )}
            >
                <div className="flex items-center gap-2">
                    <GameMedallion size="sm" tone="carrot">
                        <GameLeafIcon />
                    </GameMedallion>
                    <label
                        htmlFor={labelId}
                        className="block text-[15px] font-extrabold leading-5"
                    >
                        Ukrasno jesensko lišće
                    </label>
                </div>
                <select
                    id={labelId}
                    value={currentTarget.id}
                    onChange={(event) => {
                        setTargetId(event.target.value);
                        setError(false);
                    }}
                    className="w-full rounded-xl border-2 border-tertiary bg-background px-2 py-2 font-bold disabled:opacity-60"
                    disabled={Boolean(snapshot.action)}
                >
                    {targets.map((target, index) => (
                        <option key={target.id} value={target.id}>
                            {target.name === 'LeafRake'
                                ? 'Grablje'
                                : 'Hrpa lišća'}{' '}
                            · {index + 1}
                        </option>
                    ))}
                </select>
                <label className="flex items-center gap-2 font-bold">
                    <input
                        type="checkbox"
                        checked={sound}
                        onChange={(event) => setSound(event.target.checked)}
                        className="size-4 accent-[#4c9a1d]"
                    />
                    Šuškanje
                </label>
                <GameCandyButton
                    fullWidth
                    tone="grass"
                    disabled={
                        !snapshot.available ||
                        dragging ||
                        Boolean(snapshot.action)
                    }
                    onClick={() =>
                        setError(!controller.request(currentTarget.id, sound))
                    }
                >
                    Razgrni lišće
                </GameCandyButton>
                <p
                    role="status"
                    className="min-h-10 text-xs font-semibold text-muted-foreground"
                >
                    {error
                        ? 'Predmet se još učitava. Pokušaj ponovno.'
                        : snapshot.action
                          ? 'Kratki predah prije novog razgrtanja…'
                          : snapshot.lastTargetId
                            ? 'Ukrasno lišće je razgrnuto.'
                            : 'Samo ukrasni trenutak, bez radova u vrtu i nagrada.'}
                </p>
            </section>
        </Popper>
    );
}
