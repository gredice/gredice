import assert from 'node:assert/strict';
import test from 'node:test';
import {
    isSharedPublicProjection,
    publicProfileId,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { publicProfileTables } from '../src/cache/publicReadTables';

test('profile data and contribution titles share only their reviewed keys and revisions', () => {
    const id = 'b8af4fa0-88e1-433c-8e89-4b237b6fa2f2';
    const profile = `profile:v3:${id}`;
    const labels = 'profile-labels:v1:2,17,100';
    const dataTables = [
        'accounts',
        'users',
        'account_users',
        'account_achievements',
        'gardens',
        'garden_previews',
        'community_edit_requests',
    ];
    const labelTables = [
        'entities',
        'entity_types',
        'attribute_values',
        'attribute_definitions',
    ];
    const data = publicReadDependencies(dataTables);
    const catalog = publicReadDependencies(labelTables);
    const legacy = publicReadDependencies(publicProfileTables);

    assert.equal(publicProfileId(profile, data), id);
    assert.equal(isSharedPublicProjection(profile, data), true);
    assert.equal(isSharedPublicProjection(labels, catalog), true);
    assert.equal(isSharedPublicProjection(labels, legacy), false);
    assert.equal(isSharedPublicProjection(profile, legacy), false);
    assert.equal(publicProfileId(profile, legacy), undefined);
    for (const key of [
        `profile:v2:${id}`,
        `profile:v3:${id.toUpperCase()}`,
        `${profile}:private`,
        'users:public-leaderboard:v1',
    ]) {
        assert.equal(isSharedPublicProjection(key, data), false);
        assert.equal(publicProfileId(key, data), undefined);
    }
    for (const key of [
        'profile-labels:v1:',
        'profile-labels:v1:1,2,3,4,5,6,7',
        'profile-labels:v2:1',
        `${labels}:private`,
    ]) {
        assert.equal(isSharedPublicProjection(key, catalog), false);
    }
    for (const [key, tables] of [
        [profile, dataTables],
        [labels, labelTables],
    ] as const) {
        for (const omitted of tables) {
            const deps = publicReadDependencies(
                tables.filter((table) => table !== omitted),
            );
            assert.equal(isSharedPublicProjection(key, deps), false);
            assert.equal(publicProfileId(key, deps), undefined);
        }
    }
});
