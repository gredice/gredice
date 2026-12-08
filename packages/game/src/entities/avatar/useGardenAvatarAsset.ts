import { useEffect, useState, useSyncExternalStore } from 'react';
import type { GameAssetName } from '../../data/models';
import {
    forgetFailedGameGLTF,
    getGameResourceCache,
    isGameGLTFResident,
    loadGameGLTF,
    subscribeGameResourceCache,
} from '../../scene/resources/gameGLTFResources';
import { useGameState } from '../../useGameState';
import { resolveGameAssetModelUrl } from '../../utils/useGameGLTF';
import { defaultGardenAvatarAsset } from './gardenAvatarAssets';

/**
 * Loads an avatar GLB and calls `onLoaded` once it can be worn, or
 * `onFailed` when it cannot. Returns the effect cleanup.
 *
 * Loading through `loadGameGLTF` registers the GLB with the resource cache
 * even when a later pick wins the race, so the cache can evict it. A failed
 * load is forgotten, so a later attempt fetches it again.
 */
function loadGardenAvatarForSwap(
    url: string,
    onLoaded: () => void,
    onFailed: () => void,
) {
    let current = true;
    let releaseHandoff: (() => void) | undefined;
    loadGameGLTF(url).then(
        () => {
            if (current) {
                // A GLB loaded earlier may be past its grace period, so hold
                // it until the avatar's own reference takes over.
                releaseHandoff = getGameResourceCache().acquire(url, 'gltf');
                onLoaded();
            }
        },
        () => {
            forgetFailedGameGLTF(url);
            if (current) {
                onFailed();
            }
        },
    );
    return () => {
        current = false;
        // Runs once the avatar wears the model, just before its own
        // reference is taken in the same commit; the cache sweeps only on a
        // timer, so the GLB stays loaded in between.
        releaseHandoff?.();
    };
}

const noFailures: ReadonlySet<GameAssetName> = new Set();

type GardenAvatarLoadFailures = {
    selection: GameAssetName;
    assetNames: ReadonlySet<GameAssetName>;
};

/**
 * The model an avatar wears, or `null` until one has loaded, so an avatar
 * appears once it is ready and a load never suspends or throws into the
 * scene. The player's avatar and every visitor use it.
 *
 * - A newly picked model replaces the worn one only once its GLB has
 *   loaded; the worn one stays on meanwhile and when the load fails.
 * - While nothing is worn, a model that cannot load falls back to the
 *   default.
 * - Each model is tried once per pick, so a lasting outage does not retry
 *   in a loop. Picking again retries, and so does a model another avatar
 *   has loaded since.
 */
export function useGardenAvatarAsset(assetName: GameAssetName) {
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
    const [wornAssetName, setWornAssetName] = useState<GameAssetName | null>(
        null,
    );
    const [failures, setFailures] = useState<GardenAvatarLoadFailures>({
        selection: assetName,
        assetNames: new Set(),
    });
    // A new pick, including picking a failed model again, starts afresh.
    if (failures.selection !== assetName) {
        setFailures({ selection: assetName, assetNames: new Set() });
    }
    const failedAssetNames =
        failures.selection === assetName ? failures.assetNames : noFailures;
    // A failed model another avatar has loaded since can be worn after all;
    // the subscription re-renders this avatar when that happens.
    const residentFailures = useSyncExternalStore(
        subscribeGameResourceCache,
        () =>
            [...failedAssetNames]
                .filter((candidate) =>
                    isGameGLTFResident(
                        resolveGameAssetModelUrl(appBaseUrl, candidate),
                    ),
                )
                .join(' '),
        () => '',
    );
    const hasFailed = (candidate: GameAssetName) =>
        failedAssetNames.has(candidate) &&
        !residentFailures.split(' ').includes(candidate);
    const targetAssetName =
        wornAssetName === null && hasFailed(assetName)
            ? defaultGardenAvatarAsset
            : assetName;
    const targetFailed = hasFailed(targetAssetName);
    useEffect(() => {
        if (targetAssetName === wornAssetName || targetFailed) {
            return;
        }
        return loadGardenAvatarForSwap(
            resolveGameAssetModelUrl(appBaseUrl, targetAssetName),
            () => setWornAssetName(targetAssetName),
            () =>
                setFailures((previous) => ({
                    selection: assetName,
                    assetNames: new Set([
                        ...(previous.selection === assetName
                            ? previous.assetNames
                            : []),
                        targetAssetName,
                    ]),
                })),
        );
    }, [appBaseUrl, assetName, targetAssetName, targetFailed, wornAssetName]);
    return wornAssetName;
}
