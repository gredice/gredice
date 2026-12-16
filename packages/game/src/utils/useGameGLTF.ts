import { useEffect, useMemo } from 'react';
import { type GameAssetName, gameAssetModels } from '../data/models';
import type { GLTFResult } from '../models/GameAssets';
import { registerModelLodSource } from '../scene/modelLod/modelLod';
import { modelLodProfiles } from '../scene/modelLod/modelLodProfiles';
import {
    getGameResourceCache,
    loadGameGLTF,
    readGameGLTF,
    trackGameGLTF,
} from '../scene/resources/gameGLTFResources';
import { useGameState } from '../useGameState';
import {
    configureGameGLTFColorPaletteMaterials,
    normalizeGameGLTFMatteMetalness,
} from './configureGameGLTFMaterials';

export function resolveGameAssetModelUrl(
    appBaseUrl: string,
    assetName: GameAssetName,
) {
    return appBaseUrl + gameAssetModels[assetName].url;
}

export function preloadGameAssetModels(
    appBaseUrl: string,
    assetNames: readonly GameAssetName[],
) {
    for (const assetName of assetNames) {
        // Failures surface through the suspending consumer's error boundary.
        loadGameGLTF(resolveGameAssetModelUrl(appBaseUrl, assetName)).catch(
            () => undefined,
        );
    }
}

export function useGameGLTF(assetName: GameAssetName) {
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
    const url = resolveGameAssetModelUrl(appBaseUrl, assetName);
    const gltf = readGameGLTF(url) as unknown as GLTFResult;

    // Mounted consumers hold a reference so the shared cache never evicts
    // geometry, materials, or textures that are still on screen.
    useEffect(() => {
        trackGameGLTF(url, gltf);
        return getGameResourceCache().acquire(url, 'gltf');
    }, [gltf, url]);

    return useMemo(() => {
        configureGameGLTFColorPaletteMaterials(gltf);
        normalizeGameGLTFMatteMetalness(gltf);
        registerModelLodSource(gltf.scene, modelLodProfiles[assetName]);
        return gltf;
    }, [gltf, assetName]);
}
