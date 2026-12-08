import { useEffect, useState } from 'react';
import type { GameAssetName } from '../../data/models';
import {
    forgetFailedGameGLTF,
    getGameResourceCache,
    isGameGLTFResident,
    loadGameGLTF,
} from '../../scene/resources/gameGLTFResources';
import { useGameState } from '../../useGameState';
import { resolveGameAssetModelUrl } from '../../utils/useGameGLTF';
import { defaultGardenAvatarAsset } from './gardenAvatarAssets';

/**
 * Loads an avatar GLB for a swap and calls `onLoaded` once it can be worn,
 * or `onFailed` when it cannot. Returns the effect cleanup.
 *
 * Loading through `loadGameGLTF` registers the GLB with the resource cache
 * even when a later pick wins the race, so the cache can evict it. A failed
 * load is forgotten so a later pick, or the next mount, fetches it again.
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

/**
 * The model the player's avatar wears. A newly picked model replaces the
 * worn one only once its GLB has loaded, so the actor, its pose and the
 * camera carry on meanwhile, and a load that fails leaves the worn model on.
 */
export function useWornGardenAvatarAsset(assetName: GameAssetName) {
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
    const [wornAssetName, setWornAssetName] = useState(assetName);
    useEffect(() => {
        if (assetName === wornAssetName) {
            return;
        }
        return loadGardenAvatarForSwap(
            resolveGameAssetModelUrl(appBaseUrl, assetName),
            () => setWornAssetName(assetName),
            () => undefined,
        );
    }, [appBaseUrl, assetName, wornAssetName]);
    return wornAssetName;
}

/**
 * The model another visitor wears, or `null` until one has loaded: a visitor
 * appears once their avatar is ready rather than suspending the scene. An
 * avatar that fails to load falls back to the default while nothing is worn,
 * and a later change swaps the worn model once the new one has loaded.
 */
export function useVisitorGardenAvatarAsset(assetName: GameAssetName) {
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
    const [wornAssetName, setWornAssetName] = useState<GameAssetName | null>(
        () =>
            isGameGLTFResident(resolveGameAssetModelUrl(appBaseUrl, assetName))
                ? assetName
                : null,
    );
    const [failedAssetNames, setFailedAssetNames] = useState<
        ReadonlySet<GameAssetName>
    >(() => new Set());
    const targetAssetName =
        wornAssetName === null && failedAssetNames.has(assetName)
            ? defaultGardenAvatarAsset
            : assetName;
    useEffect(() => {
        // Each failed asset is tried once per visitor, so a lasting outage
        // does not retry in a loop.
        if (
            targetAssetName === wornAssetName ||
            failedAssetNames.has(targetAssetName)
        ) {
            return;
        }
        return loadGardenAvatarForSwap(
            resolveGameAssetModelUrl(appBaseUrl, targetAssetName),
            () => setWornAssetName(targetAssetName),
            () =>
                setFailedAssetNames(
                    (failed) => new Set([...failed, targetAssetName]),
                ),
        );
    }, [appBaseUrl, failedAssetNames, targetAssetName, wornAssetName]);
    return wornAssetName;
}
