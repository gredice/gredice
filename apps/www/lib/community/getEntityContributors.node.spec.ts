import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { userIdToPublicId } from '@gredice/js/publicId';
import { emptyCommunityEntityContributors } from '../../components/community-edits/communityContributors';

test('directory credits recover after a storage failure and expose only public identities', async (t) => {
    const editor = {
        userId: randomUUID(),
        displayName: 'private@example.test',
        avatarUrl: 'https://example.test/ana.png',
        lastAppliedAt: new Date('2026-02-02T00:00:00Z'),
        editCount: 2,
    };
    const legacy = { ...editor, userId: 'legacy' };
    const section = { ...editor, editCount: 1 };
    const failure = new Error('Storage unavailable');
    let available = false;
    t.mock.module('@gredice/storage', {
        exports: {
            async getCommunityEntityContributors(entityId: number) {
                assert.equal(entityId, 42);
                if (!available) throw failure;
                return {
                    contributors: [legacy, editor],
                    sections: { growth: [section, legacy] },
                    lastAppliedAt: editor.lastAppliedAt,
                };
            },
        },
    });
    const { getEntityContributors } = await import('./getEntityContributors');
    const errors = t.mock.method(console, 'error', () => {});
    assert.deepEqual(
        await getEntityContributors(42),
        emptyCommunityEntityContributors,
    );
    assert.deepEqual(errors.mock.calls[0].arguments, [
        'Failed to load community contributors',
        { entityId: 42, error: failure },
    ]);
    available = true;
    const credit = {
        publicId: userIdToPublicId(editor.userId),
        displayName: 'Vrtlar',
        avatarUrl: editor.avatarUrl,
        lastEditedAt: editor.lastAppliedAt.toISOString(),
        editCount: 2,
    };
    assert.deepEqual(await getEntityContributors(42), {
        contributors: [credit],
        sections: { growth: [{ ...credit, editCount: 1 }] },
        lastEditedAt: credit.lastEditedAt,
    });
});
