import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAchievementDefinitions } from '@gredice/js/achievements';

test('native public Garden member counts track the current achievement catalogue', async () => {
    const keys: unknown = JSON.parse(
        await readFile(
            new URL(
                '../../internal/publicgarden/achievement_keys.json',
                import.meta.url,
            ),
            'utf8',
        ),
    );
    assert.deepEqual(
        keys,
        getAchievementDefinitions().map(({ key }) => key),
    );
});
