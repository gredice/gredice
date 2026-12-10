import {
    createContext,
    type PropsWithChildren,
    useContext,
    useMemo,
} from 'react';
import { useBlockData } from '../hooks/useBlockData';
import { useBlockDelete } from '../hooks/useBlockDelete';
import { useBlockMove } from '../hooks/useBlockMove';
import { useBlockRecycle } from '../hooks/useBlockRecycle';
import { useBlockRotate } from '../hooks/useBlockRotate';
import { useCurrentGardenCache } from '../hooks/useCurrentGarden';
import { useGardenBoxStoreBlock } from '../hooks/useGardenBoxStoreBlock';

function useInteractionActions() {
    const { data: blocksData } = useBlockData();
    const getCurrentGarden = useCurrentGardenCache();
    const { mutateAsync: deleteBlocks } = useBlockDelete();
    const { mutateAsync: moveBlock } = useBlockMove();
    const { mutateAsync: recycleBlock } = useBlockRecycle();
    const { mutate: rotateBlock } = useBlockRotate();
    const { mutateAsync: storeBlockInGardenBox } = useGardenBoxStoreBlock();
    return useMemo(
        () => ({
            blocksData,
            getCurrentGarden,
            deleteBlocks,
            moveBlock,
            recycleBlock,
            rotateBlock,
            storeBlockInGardenBox,
        }),
        [
            blocksData,
            getCurrentGarden,
            deleteBlocks,
            moveBlock,
            recycleBlock,
            rotateBlock,
            storeBlockInGardenBox,
        ],
    );
}

export const EntityInteractionActionsContext = createContext<ReturnType<
    typeof useInteractionActions
> | null>(null);

// Mutation status and pointer state are independent. All targets in a scene
// can dispatch through the same functions while retaining their own gestures.
export function EntityInteractionActionsProvider({
    children,
}: PropsWithChildren) {
    const actions = useInteractionActions();
    return (
        <EntityInteractionActionsContext value={actions}>
            {children}
        </EntityInteractionActionsContext>
    );
}

export function useEntityInteractionActions() {
    const actions = useContext(EntityInteractionActionsContext);
    if (!actions)
        throw new Error('Entity interaction actions require a provider');
    return actions;
}
