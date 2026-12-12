import {
    createContext,
    type PropsWithChildren,
    useContext,
    useMemo,
} from 'react';
import {
    useSceneFixedTimeSeconds,
    useSceneRuntimeVisible,
} from '../scene/SceneTime';
import type { LocalSnowCoverField } from '../snow/localSnowCover';
import { GameStateContext } from '../useGameState';
import { createSnowContacts } from './snowContacts';

const SnowContactsContext = createContext<ReturnType<
    typeof createSnowContacts
> | null>(null);

export function SnowContactsProvider({
    children,
    localSnow,
}: PropsWithChildren<{ localSnow: LocalSnowCoverField }>) {
    const store = useContext(GameStateContext);
    const fixedTime = useSceneFixedTimeSeconds();
    const visible = useSceneRuntimeVisible();
    const contacts = useMemo(
        () =>
            store && visible && fixedTime === undefined
                ? createSnowContacts(store.getState, localSnow)
                : null,
        [store, visible, fixedTime, localSnow],
    );
    return (
        <SnowContactsContext.Provider value={contacts}>
            {children}
        </SnowContactsContext.Provider>
    );
}

export function useSnowContacts() {
    return useContext(SnowContactsContext);
}
