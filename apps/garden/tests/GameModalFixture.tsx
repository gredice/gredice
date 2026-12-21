import { GameGiftIcon } from '@gredice/ui/GameIcons';
import { useRef, useState } from 'react';
import { GameModal } from '../../../packages/game/src/shared-ui/game-modal';
import { GameInput } from '../../../packages/game/src/shared-ui/game-pieces/GameInput';
import { GameCandyButton } from '../../../packages/game/src/shared-ui/game-pieces/GamePieces';

/**
 * A closed game modal opened from a button. The note field is its first
 * tabbable control; with `focusSave` the modal asks to focus the save
 * button instead, through `initialFocus`.
 */
export function GameModalInitialFocusFixture({
    focusSave,
}: {
    focusSave: boolean;
}) {
    const [open, setOpen] = useState(false);
    const saveRef = useRef<HTMLButtonElement>(null);

    return (
        <>
            <button onClick={() => setOpen(true)} type="button">
                Otvori bilješku
            </button>
            <GameModal
                headerIcon={<GameGiftIcon />}
                initialFocus={focusSave ? saveRef : undefined}
                onOpenChange={setOpen}
                open={open}
                title="Bilješka o gredici"
            >
                <GameInput label="Bilješka" name="game-modal-note" />
                <GameCandyButton ref={saveRef} tone="grass" type="button">
                    Spremi bilješku
                </GameCandyButton>
            </GameModal>
        </>
    );
}

/**
 * An open game modal with a header icon, a description and, optionally,
 * help and a header action.
 */
export function GameModalTitleFixture({
    title,
    withAction = false,
    withHelp,
}: {
    title: string;
    withAction?: boolean;
    withHelp: boolean;
}) {
    return (
        <GameModal
            headerAction={
                withAction ? (
                    <GameCandyButton size="sm" tone="cream" type="button">
                        Osvježi
                    </GameCandyButton>
                ) : undefined
            }
            headerDescription="Zadnjih sedam dana"
            headerIcon={<GameGiftIcon />}
            help={
                withHelp
                    ? {
                          content: 'Očitanja dolaze sa senzora u gredici.',
                          label: 'O očitanjima',
                      }
                    : undefined
            }
            open
            title={title}
        >
            <p>Vlažnost tla mjeri se svakih sat vremena.</p>
        </GameModal>
    );
}

/**
 * A game modal that mounts already open, the way a panel loaded on demand
 * (the wooden sign, the gift box) does the first time it is asked for.
 */
export function GameModalMountedOpenFixture({
    frameless = false,
}: {
    frameless?: boolean;
}) {
    return (
        <GameModal
            frameless={frameless}
            headerIcon={frameless ? undefined : <GameGiftIcon />}
            open
            title="Poklon iz vrta"
        >
            <p>Vlažnost tla mjeri se svakih sat vremena.</p>
        </GameModal>
    );
}
