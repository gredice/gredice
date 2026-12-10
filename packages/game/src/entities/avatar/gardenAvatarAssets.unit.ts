import assert from 'node:assert/strict';
import test from 'node:test';
import { AVATAR_OPTIONS } from '@gredice/ui/AvatarSelectionMenu';
import { gameAssetModels } from '../../data/models';
import {
    defaultGardenAvatarAsset,
    gardenAvatarAssetsById,
    getGardenAvatarConfig,
    getGardenAvatarId,
    resolveGardenAvatarAsset,
    resolveGardenAvatarAssetById,
} from './gardenAvatarAssets';

test('every profile avatar selects a distinct registered game model', () => {
    assert.deepEqual(
        [...gardenAvatarAssetsById.keys()].sort(),
        AVATAR_OPTIONS.map(({ id }) => id).sort(),
    );
    assert.equal(
        new Set(gardenAvatarAssetsById.values()).size,
        gardenAvatarAssetsById.size,
    );

    for (const { id, avatarUrl } of AVATAR_OPTIONS) {
        const assetName = resolveGardenAvatarAsset(avatarUrl);
        assert.equal(assetName, gardenAvatarAssetsById.get(id), id);
        assert.ok(Object.hasOwn(gameAssetModels, assetName), assetName);
    }

    assert.equal(gardenAvatarAssetsById.get('farmer-male'), 'FarmerAvatar');
});

test('only the bug and frog avatar assets use a non-figure rig', () => {
    const kinds = [...gardenAvatarAssetsById.values()].map((asset) => ({
        asset,
        kind: getGardenAvatarConfig(asset).kind,
    }));

    assert.deepEqual(
        kinds.filter(({ kind }) => kind !== 'figure'),
        [
            { asset: 'ButterflyAvatar', kind: 'flyer' },
            { asset: 'BumblebeeAvatar', kind: 'flyer' },
            { asset: 'LadybugAvatar', kind: 'crawler' },
            { asset: 'GardenFrogAvatar', kind: 'hopper' },
        ],
    );
});

test('only known profile avatar URLs select a variant', () => {
    for (const avatarUrl of [
        null,
        undefined,
        '',
        'https://example.com/uploads/garden-cat.webp',
        'https://cdn.gredice.com/avatars/unknown.webp',
    ]) {
        assert.equal(resolveGardenAvatarAsset(avatarUrl), 'FarmerAvatar');
    }
});

test('visitor presence round-trips every avatar through its profile id', () => {
    for (const [id, assetName] of gardenAvatarAssetsById) {
        assert.equal(getGardenAvatarId(assetName), id);
        assert.equal(resolveGardenAvatarAssetById(id), assetName);
    }
});

test('every avatar id passes the visitor presence API rule', () => {
    // apps/api/lib/garden/publicGardenVisitorPresence.ts visitorAvatarSchema
    for (const id of gardenAvatarAssetsById.keys()) {
        assert.ok(id.length <= 32, id);
        assert.match(id, /^[a-z]+(?:-[a-z]+){0,3}$/);
    }
});

test('an avatar id this build does not know walks as the default', () => {
    for (const id of [undefined, '', 'new-avatar-next-year', 'Bumblebee']) {
        assert.equal(resolveGardenAvatarAssetById(id), defaultGardenAvatarAsset);
    }
});
