import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import * as storage from '@gredice/storage';
import { z } from 'zod';

// An in-memory stand-in for the few Redis commands presence uses.
const values = new Map<string, unknown>();
const sortedSets = new Map<string, Map<string, number>>();
function sortedSet(key: string) {
    let set = sortedSets.get(key);
    if (!set) {
        set = new Map();
        sortedSets.set(key, set);
    }
    return set;
}
const fakeRedis = {
    async del(...keys: string[]) {
        for (const key of keys) values.delete(key);
        return keys.length;
    },
    async expire() {
        return 1;
    },
    async get(key: string) {
        return values.get(key) ?? null;
    },
    async incr() {
        return 1;
    },
    async mget(...keys: string[]) {
        return keys.map((key) => values.get(key) ?? null);
    },
    async set(key: string, value: unknown) {
        // Upstash stores objects as JSON.
        values.set(key, JSON.stringify(value));
        return 'OK';
    },
    async zadd(key: string, entry: { member: string; score: number }) {
        sortedSet(key).set(entry.member, entry.score);
        return 1;
    },
    async zrange(key: string, start: number, stop: number) {
        return [...sortedSet(key)]
            .sort(([, left], [, right]) => right - left)
            .map(([member]) => member)
            .slice(start, stop + 1);
    },
    async zrem(key: string, ...members: string[]) {
        for (const member of members) sortedSet(key).delete(member);
        return members.length;
    },
    async zremrangebyrank() {
        return 0;
    },
    async zremrangebyscore(key: string, _min: string, max: number) {
        for (const [member, score] of sortedSet(key)) {
            if (score <= max) sortedSet(key).delete(member);
        }
        return 0;
    },
};

mock.module('@gredice/storage', {
    exports: { ...storage, redisCacheClient: () => fakeRedis },
});

const { removePublicGardenVisitorPresence, updatePublicGardenVisitorPresence } =
    await import('./publicGardenVisitorPresence');

// The entry as API versions before avatar presence read it, strictly.
const previousEntrySchema = z
    .object({
        capabilityHash: z.string().regex(/^[0-9a-f]{64}$/),
        visitor: z
            .object({
                crouchAmount: z.number(),
                grounded: z.boolean(),
                headPitch: z.number(),
                id: z.string().uuid(),
                movingSpeed: z.number(),
                position: z.tuple([z.number(), z.number(), z.number()]),
                updatedAt: z.number().int(),
                view: z.enum(['overview', 'third-person', 'first-person']),
                yaw: z.number(),
            })
            .strict(),
    })
    .strict();

const gardenId = 7;
const frogId = '00000000-0000-4000-8000-00000000000f';
const peerId = '00000000-0000-4000-8000-00000000000a';
const entryKey = (id: string) => `public-garden:7:visitors:v2:${id}`;

type Presence = Parameters<
    typeof updatePublicGardenVisitorPresence
>[0]['presence'];

function presence(
    visitorId: string,
    look: { avatar?: string; seated?: boolean },
): Presence {
    return {
        action: 'presence',
        crouchAmount: 0,
        grounded: true,
        headPitch: 0,
        movingSpeed: 0,
        position: [1, 0, 2],
        view: 'third-person',
        visitorId,
        yaw: 0,
        ...look,
    };
}

async function update(
    visitorId: string,
    look: { avatar?: string; seated?: boolean },
    visitorCapability?: string,
) {
    const result = await updatePublicGardenVisitorPresence({
        gardenId,
        presence: { ...presence(visitorId, look), visitorCapability },
    });
    assert.equal(result.status, 'ok');
    return result;
}

test('shares a visitor look while every API version reads the same entry', async () => {
    const frog = await update(frogId, { avatar: 'garden-frog', seated: true });
    assert.ok(frog.status === 'ok');
    const frogCapability = frog.visitorCapability;

    // Older API versions still parse the entry, so all share one list.
    assert.equal(
        previousEntrySchema.safeParse(
            JSON.parse(String(values.get(entryKey(frogId)))),
        ).success,
        true,
    );

    const peer = await update(peerId, {});
    assert.ok(peer.status === 'ok');
    assert.deepEqual(
        peer.visitors.map(({ avatar, id, seated }) => ({ avatar, id, seated })),
        [{ avatar: 'garden-frog', id: frogId, seated: true }],
    );
    // The default look stores nothing beside the entry.
    assert.equal(values.has(`${entryKey(peerId)}:look`), false);

    // Back to the default avatar, standing: the stored look goes.
    await update(frogId, {}, frogCapability);
    assert.equal(values.has(`${entryKey(frogId)}:look`), false);
    const peerAgain = await update(peerId, {}, peer.visitorCapability);
    assert.ok(peerAgain.status === 'ok');
    assert.deepEqual(
        peerAgain.visitors.map(({ avatar, seated }) => ({ avatar, seated })),
        [{ avatar: undefined, seated: undefined }],
    );

    // Leaving removes the entry and the look.
    await update(frogId, { avatar: 'ladybug' }, frogCapability);
    assert.equal(values.has(`${entryKey(frogId)}:look`), true);
    const left = await removePublicGardenVisitorPresence({
        gardenId,
        visitorCapability: frogCapability,
        visitorId: frogId,
    });
    assert.equal(left.status, 'removed');
    assert.equal(values.has(entryKey(frogId)), false);
    assert.equal(values.has(`${entryKey(frogId)}:look`), false);
});
