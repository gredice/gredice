import { defaultLocalSandboxStorageKey, type GameScene } from '@gredice/game';
import type { ComponentProps } from 'react';
import { getGardenGameFlags } from '../../getGardenGameFlags';
import { DebugScenePage } from '../DebugScenePage';
import {
    resolveGameProfileDate,
    serializeGameProfileDate,
} from '../profile/game/profileDate';
import { DebugGameScene } from './DebugGameScene';
import { SandboxDebugActions } from './SandboxDebugActions';

export const instant = false;

export default async function DebugSandboxPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const query = await searchParams;
    const freezeTime = resolveGameProfileDate(
        Array.isArray(query.date) ? query.date[0] : query.date,
    );
    // ?avatar=<profile avatar id> walks as that avatar's figure.
    const avatarId = Array.isArray(query.avatar)
        ? query.avatar[0]
        : query.avatar;
    const managedFlags = await getGardenGameFlags();
    const debugSandboxFlags = {
        ...managedFlags,
        enableDebugHudFlag: true,
        enableGardenAvatarFlag: true,
    } satisfies NonNullable<ComponentProps<typeof GameScene>['flags']>;

    return (
        <DebugScenePage
            title="Lokalni vrt"
            actions={
                <SandboxDebugActions
                    storageKey={defaultLocalSandboxStorageKey}
                />
            }
        >
            <DebugGameScene
                className="h-full w-full"
                dayNightCycleDisabled={false}
                debugAvatarId={avatarId}
                deferDetails={false}
                flags={debugSandboxFlags}
                freezeTime={serializeGameProfileDate(freezeTime)}
                localSandboxStorageKey={defaultLocalSandboxStorageKey}
                noSound
            />
        </DebugScenePage>
    );
}
