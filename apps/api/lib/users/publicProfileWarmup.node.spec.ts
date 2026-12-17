import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { userIdToPublicId } from '@gredice/js/publicId';

test('popular profiles have bounded admission, a single lease and a fresh miss after claiming it', async (t) => {
    const log = t.mock.method(console, 'info', () => {});
    let now = 0;
    t.mock.method(performance, 'now', () => now);
    const ids = Array.from({ length: 10 }, () => randomUUID());
    const members = ids.map(userIdToPublicId);
    const today = [
        'invalid',
        500,
        `${members[0]}=`,
        300,
        members[0],
        1,
        ...members.slice(1).flatMap((id, i) => [id, i + 2]),
    ];
    const yesterday = [members[1], '20'];
    let available = true;
    let leased = false;
    const claim = t.mock.fn(async () => {
        if (leased) return null;
        leased = true;
        return 'OK';
    });
    const range = t.mock.fn(
        async (key: string, start: number, stop: number) => {
            assert.deepEqual([start, stop], [0, 127]);
            return key.endsWith(':2') ? today : yesterday;
        },
    );
    t.mock.method(Date, 'now', () => 2 * 86_400_000);
    const redis = {
        set: claim,
        zrange: range,
        eval: async () => {
            throw new Error('demand store offline');
        },
    };
    const getUser = t.mock.fn(async (id: string) => ({
        id,
        displayName: 'Ana',
        accounts: [{ accountId: id }],
    }));
    const gardens = t.mock.fn(async () => []);
    const labels = t.mock.fn(async () => []);
    const summary = t.mock.fn(async () => ({
        acceptedCount: 1,
        pages: [{ entityId: 12, appliedAt: new Date(), sectionKey: null }],
    }));
    const probes: string[] = [];
    let fallback = false;
    const cache = new Map<string, unknown>();
    t.mock.module('@gredice/storage', {
        exports: {
            publicReadDatabaseIdentity: () => 'db',
            redisFailFastClient: () => (available ? redis : null),
            publicProfileDataTables: ['users'],
            publicProfileLabelTables: ['entities'],
            publicReadCached: async (
                key: string,
                read: () => Promise<unknown>,
                _tables: string[],
                ttl: unknown,
                _paused: unknown,
                lookup: { outcome: string },
            ) => {
                assert.equal(ttl, undefined);
                probes.push(key);
                lookup.outcome = fallback
                    ? 'fallback'
                    : cache.has(key)
                      ? 'hit'
                      : 'miss';
                if (lookup.outcome === 'hit') return cache.get(key);
                const value = await read();
                if (value) cache.set(key, value);
                return value;
            },
            getUser,
            getPublicProfileGardens: gardens,
            getAccountAchievements: async () => [],
            getCommunityContributionSummaryForUser: summary,
            getEntityDisplayLabels: labels,
            communityEditableSectionLabel: () => null,
            getCommunityEditableFieldDefinition: () => undefined,
            parseCommunityEntitySuggestionRequest: () => undefined,
        },
    });
    const { warmPopularPublicProfiles: warm, recordPublicProfileDemand } =
        await import('./publicProfileWarmup');

    await recordPublicProfileDemand(members[0]); // optional write failure
    available = false;
    await warm(0);
    available = true;
    await warm(-20_000);
    assert.equal(range.mock.callCount(), 0);
    fallback = true;
    await warm(0);
    assert.equal(claim.mock.callCount(), 0);
    fallback = false;
    claim.mock.mockImplementationOnce(async () => {
        fallback = true;
        return 'OK';
    });
    await warm(0);
    assert.equal(getUser.mock.callCount(), 0, 'witness lost during claim');
    fallback = false;
    claim.mock.mockImplementationOnce(async () => {
        now = 8000;
        return 'OK';
    });
    await warm(0);
    assert.equal(
        getUser.mock.callCount(),
        0,
        'lease took the remaining budget',
    );

    now = 0;
    getUser.mock.mockImplementationOnce(async (id) => {
        now = 8000;
        return { id, displayName: 'Ana', accounts: [{ accountId: id }] };
    });
    await warm(0);
    assert.equal(
        gardens.mock.callCount(),
        0,
        'no hydration after slow user lookup',
    );
    assert.equal(cache.size, 0);

    now = 0;
    leased = false;
    summary.mock.mockImplementationOnce(async () => {
        now = 8000;
        return {
            acceptedCount: 1,
            pages: [{ entityId: 12, appliedAt: new Date(), sectionKey: null }],
        };
    });
    await warm(0);
    assert.equal(
        labels.mock.callCount(),
        0,
        'no labels or next profile after budget',
    );
    assert.equal(cache.size, 1);

    now = 0;
    leased = false;
    probes.length = 0;
    cache.clear();
    getUser.mock.resetCalls();
    claim.mock.resetCalls();
    await Promise.all([warm(0), warm(0)]);
    assert.equal(claim.mock.callCount(), 2);
    assert.deepEqual(
        getUser.mock.calls.map(({ arguments: [id] }) => id),
        [ids[1], ...ids.slice(3).reverse()],
    );
    assert.equal(labels.mock.callCount(), 1, 'shared label set filled once');
    assert.deepEqual(log.mock.calls.at(-1)?.arguments[1], {
        candidates: 8,
        hits: 0,
        origin: 8,
        missing: 0,
    });
    assert.equal(probes[0], `profile:v3:${ids[1]}`);
    assert.ok(cache.has('profile-labels:v1:12'));
    assert.equal(
        cache.size,
        9,
        'at most eight profiles and one shared label batch',
    );
});
