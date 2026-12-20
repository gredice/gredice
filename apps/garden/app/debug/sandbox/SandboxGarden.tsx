import {
    defaultLocalSandboxStorageKey,
    type WinterGardenId,
    type WinterModelName,
    winterGardenStorageKey,
    winterGardens,
} from '@gredice/game';
import { getSeasonDebugDates } from '@gredice/game/seasonal-debug';
import { getWinterItem } from '@gredice/js/winterCollection';
import { getGardenGameFlags } from '../../getGardenGameFlags';
import { DebugScenePage } from '../DebugScenePage';
import {
    resolveGameProfileDate,
    serializeGameProfileDate,
} from '../profile/game/profileDate';
import { winterScenes } from '../winter/winterScenes';
import { DebugGameScene } from './DebugGameScene';
import { SandboxDebugActions } from './SandboxDebugActions';

export type SandboxQuery = Record<string, string | string[] | undefined>;

function first(value: SandboxQuery[string]) {
    return Array.isArray(value) ? value[0] : value;
}

export async function SandboxGarden({
    query,
    garden,
    model,
}: {
    query: SandboxQuery;
    garden?: WinterGardenId;
    model?: WinterModelName;
}) {
    const winter = Boolean(garden || model);
    const turn = Number(first(query.rotation));
    const rotation = Number.isInteger(turn) && turn >= 0 && turn < 4 ? turn : 0;
    const storageKey = model
        ? `gredice.debug.sandbox.winter.model.${model}.${rotation}.v1`
        : garden
          ? winterGardenStorageKey(garden)
          : defaultLocalSandboxStorageKey;
    const freezeTime = resolveGameProfileDate(
        first(query.date),
        winter ? getSeasonDebugDates(2026).winter : undefined,
    );
    const managedFlags = await getGardenGameFlags();
    const back = model
        ? { href: '/debug/winter/models', label: 'Zimski modeli' }
        : garden
          ? { href: '/debug/winter', label: 'Zimski vrtovi' }
          : undefined;
    const title = model ? getWinterItem(model)?.information.label : undefined;
    return (
        <DebugScenePage
            title={title ?? 'Lokalni vrt'}
            back={back}
            actions={
                <SandboxDebugActions
                    storageKey={storageKey}
                    gardens={model ? undefined : winterGardens}
                    selected={garden}
                />
            }
        >
            <DebugGameScene
                className="h-full w-full"
                // Like the real Garden route: the loader stays until the
                // first complete frame, then the garden and the HUD arrive.
                coordinateInitialReveal
                dayNightCycleDisabled={false}
                debugAvatarId={first(query.avatar)}
                deferDetails={false}
                authenticatedGardenQueriesEnabled={false}
                flags={{
                    ...managedFlags,
                    enableDebugHudFlag: true,
                    enableGardenAvatarFlag: true,
                }}
                freezeTime={serializeGameProfileDate(freezeTime)}
                initialTimeOfDay={
                    garden
                        ? winterScenes[garden].time
                        : model === 'WinterOwl'
                          ? 0.9
                          : model === 'WinterRoeDeer'
                            ? 0.2
                            : undefined
                }
                localSandboxStorageKey={storageKey}
                winterGarden={garden}
                winterModel={model}
                modelRotation={rotation}
                winterMode={winter ? 'winter' : undefined}
                noSound
            />
        </DebugScenePage>
    );
}
