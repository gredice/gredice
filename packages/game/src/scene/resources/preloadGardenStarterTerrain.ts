import { preload } from 'react-dom';
import type { GameAssetName } from '../../data/models';
import { resolveGameAssetModelUrl } from '../../utils/useGameGLTF';
import { isGameGLTFResident } from './gameGLTFResources';
import type { GardenSceneManifest } from './gardenSceneManifest';

const starterTerrain = new Set<GameAssetName>([
    'BlockGrass',
    'BlockGround',
    'BlockSand',
]);

/** Prime only the small base terrain files used by the selected garden. */
export function preloadGardenStarterTerrain(
    appBaseUrl: string,
    manifest: GardenSceneManifest | null,
) {
    for (const asset of manifest?.assets ?? []) {
        if (asset.priority === 'idle' || !starterTerrain.has(asset.name)) {
            continue;
        }

        const url = resolveGameAssetModelUrl(appBaseUrl, asset.name);
        if (!isGameGLTFResident(url)) {
            // Three's FileLoader fetches in CORS mode with same-origin credentials.
            preload(url, { as: 'fetch', crossOrigin: 'anonymous' });
        }
    }
}
