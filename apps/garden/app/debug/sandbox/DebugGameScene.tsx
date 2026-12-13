'use client';

import {
    createWinterGarden,
    GameScene,
    type GameSceneProps,
    type WinterGardenId,
} from '@gredice/game';
import { useMemo } from 'react';
import { restoreGameProfileDate } from '../profile/game/profileDate';

export function DebugGameScene({
    freezeTime,
    winterGarden,
    ...props
}: Omit<GameSceneProps, 'freezeTime'> & {
    freezeTime?: string;
    winterGarden?: WinterGardenId;
}) {
    const date = useMemo(
        () => restoreGameProfileDate(freezeTime),
        [freezeTime],
    );
    const initial = useMemo(
        () =>
            winterGarden
                ? createWinterGarden(winterGarden)
                : props.localSandboxInitialStacks,
        [winterGarden, props.localSandboxInitialStacks],
    );
    return (
        <GameScene
            key={props.localSandboxStorageKey}
            {...props}
            localSandboxInitialStacks={initial}
            freezeTime={date}
        />
    );
}
