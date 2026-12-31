import type { Block } from '../types/Block';
import { type GameStateStore, isStagedScene } from '../useGameState';
import { type FireworkBoxName, getFireworkBox } from './fireworkBoxes';
import { getFireworkBoxLaunchStore } from './fireworkBoxLaunchStore';

/**
 * How far above its foot each open box ends, in tiles: the hinge of its lid
 * in the 3D model. The fireworks come out here.
 */
export const fireworkBoxMouthHeights = {
    FireworkBoxPeony: 0.42,
    FireworkBoxWillow: 0.56,
    FireworkBoxRing: 0.4,
    FireworkBoxCrackle: 0.28,
    FireworkBoxGarden: 0.4,
    FireworkBoxFountain: 0.66,
    FireworkBoxFinale: 0.55,
} satisfies Record<FireworkBoxName, number>;

/**
 * Whether a tap may light the boxes of this scene. Only the view of the
 * player's own garden, or of a sandbox, draws fireworks and puts a box out
 * again. On a cover, in a preview and in a garden seen on its public page a
 * box is a decoration.
 */
export function canLightFireworkBoxes(
    state: Pick<
        ReturnType<GameStateStore['getState']>,
        | 'activeDragPreview'
        | 'authenticatedGardenQueriesEnabled'
        | 'isMock'
        | 'localSandboxStorageKey'
    >,
) {
    return (
        (state.authenticatedGardenQueriesEnabled ||
            state.localSandboxStorageKey !== null) &&
        !isStagedScene(state) &&
        !state.activeDragPreview
    );
}

/** Lights a placed box. Returns false if it is firing or is not a box. */
export function lightFireworkBox({
    block,
    gameStore,
    stackHeight,
    stackPosition,
}: {
    block: Pick<Block, 'id' | 'name'>;
    gameStore: GameStateStore;
    stackHeight: number;
    stackPosition: { x: number; z: number };
}) {
    const box = getFireworkBox(block.name)?.name;
    if (!box || !canLightFireworkBoxes(gameStore.getState())) return false;
    return getFireworkBoxLaunchStore(gameStore)
        .getState()
        .launch({
            blockId: block.id,
            box,
            position: {
                x: stackPosition.x,
                y: stackHeight + fireworkBoxMouthHeights[box],
                z: stackPosition.z,
            },
        });
}
