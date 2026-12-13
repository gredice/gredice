'use client';

import {
    createWinterGarden,
    createWinterModelGarden,
    GameScene,
    type GameSceneProps,
    type WinterGardenId,
    type WinterModelName,
} from '@gredice/game';
import { createDateForGameTimeOfDay } from '@gredice/game/seasonal-debug';
import { useMemo, useState } from 'react';
import { restoreGameProfileDate } from '../profile/game/profileDate';

export function DebugGameScene({
    freezeTime,
    initialTimeOfDay,
    winterGarden,
    winterModel,
    modelRotation = 0,
    ...props
}: Omit<GameSceneProps, 'freezeTime'> & {
    freezeTime?: string;
    initialTimeOfDay?: number;
    winterGarden?: WinterGardenId;
    winterModel?: WinterModelName;
    modelRotation?: number;
}) {
    // The projected width of a five-tile square is 5√2. Leave space for
    // the editor tray on short screens and let the player zoom from there.
    const [winterZoom] = useState(() => {
        if (typeof window === 'undefined') return undefined;
        const width = (window.innerWidth - 32) / (5 * Math.SQRT2);
        const height = (window.innerHeight - 180) / 5.5;
        return Math.max(34, Math.floor(Math.min(100, width, height)));
    });
    const date = useMemo(() => {
        const restored = restoreGameProfileDate(freezeTime);
        return restored && initialTimeOfDay !== undefined
            ? createDateForGameTimeOfDay(restored, initialTimeOfDay)
            : restored;
    }, [freezeTime, initialTimeOfDay]);
    const initial = useMemo(() => {
        if (winterModel)
            return createWinterModelGarden(winterModel, modelRotation);
        if (winterGarden) return createWinterGarden(winterGarden);
        return props.localSandboxInitialStacks;
    }, [
        winterGarden,
        winterModel,
        modelRotation,
        props.localSandboxInitialStacks,
    ]);
    return (
        <GameScene
            key={props.localSandboxStorageKey}
            {...props}
            cameraZoom={
                props.cameraZoom ??
                (winterGarden || winterModel ? winterZoom : undefined)
            }
            localSandboxInitialStacks={initial}
            freezeTime={date}
        />
    );
}
