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
import { useMemo } from 'react';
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
            localSandboxInitialStacks={initial}
            freezeTime={date}
        />
    );
}
