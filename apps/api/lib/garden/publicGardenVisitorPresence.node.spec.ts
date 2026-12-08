import assert from 'node:assert/strict';
import test from 'node:test';
import {
    publicGardenVisitorClientAddress,
    publicGardenVisitorPresenceBodySchema,
    selectActivePublicGardenVisitors,
} from './publicGardenVisitorPresence';

const now = Date.parse('2026-08-07T12:00:00.000Z');

function presence(id: string, updatedAt = now) {
    return {
        crouchAmount: 0,
        grounded: true,
        headPitch: 0,
        id,
        movingSpeed: 1,
        position: [1, 0, 2],
        updatedAt,
        view: 'overview',
        yaw: 0,
    };
}

test('selects current peers and removes the local and stale visitors', () => {
    const localId = '00000000-0000-4000-8000-000000000001';
    const peerId = '00000000-0000-4000-8000-000000000002';
    const staleId = '00000000-0000-4000-8000-000000000003';
    const result = selectActivePublicGardenVisitors({
        entries: {
            [localId]: presence(localId),
            [peerId]: presence(peerId),
            [staleId]: presence(staleId, now - 16_000),
            malformed: { updatedAt: now },
        },
        now,
        visitorId: localId,
    });

    assert.deepEqual(result.visitors, [presence(peerId)]);
    assert.deepEqual(
        result.staleVisitorIds.sort(),
        [staleId, 'malformed'].sort(),
    );
});

test('accepts Redis values returned as serialized JSON', () => {
    const localId = '00000000-0000-4000-8000-000000000001';
    const peerId = '00000000-0000-4000-8000-000000000002';
    const result = selectActivePublicGardenVisitors({
        entries: { [peerId]: JSON.stringify(presence(peerId)) },
        now,
        visitorId: localId,
    });

    assert.deepEqual(result.visitors, [presence(peerId)]);
    assert.deepEqual(result.staleVisitorIds, []);
});

test('requires the private visitor capability before removing presence', () => {
    const visitorId = '00000000-0000-4000-8000-000000000001';
    assert.equal(
        publicGardenVisitorPresenceBodySchema.safeParse({
            action: 'leave',
            visitorId,
        }).success,
        false,
    );
    assert.equal(
        publicGardenVisitorPresenceBodySchema.safeParse({
            action: 'leave',
            visitorCapability: '00000000-0000-4000-8000-000000000002',
            visitorId,
        }).success,
        true,
    );
});

test('uses the platform client address instead of a prepended forwarded value', () => {
    const headers = new Headers({
        'x-forwarded-for': 'spoofed, trusted-proxy',
        'x-vercel-forwarded-for': 'visitor-address, edge-proxy',
    });
    assert.equal(publicGardenVisitorClientAddress(headers), 'visitor-address');
});

test('carries a built-in avatar id and the seated pose to peers', () => {
    const localId = '00000000-0000-4000-8000-000000000001';
    const peerId = '00000000-0000-4000-8000-000000000002';
    const body = {
        action: 'presence',
        avatar: 'garden-frog',
        crouchAmount: 0,
        grounded: true,
        headPitch: 0,
        movingSpeed: 1,
        position: [1, 0, 2],
        seated: true,
        view: 'third-person',
        visitorId: peerId,
        yaw: 0,
    };
    assert.equal(
        publicGardenVisitorPresenceBodySchema.safeParse(body).success,
        true,
    );
    // Presence without them, as older clients send it, is still valid.
    const { avatar: _, seated: __, ...withoutLook } = body;
    assert.equal(
        publicGardenVisitorPresenceBodySchema.safeParse(withoutLook).success,
        true,
    );

    const peer = { ...presence(peerId), avatar: 'garden-frog', seated: true };
    const result = selectActivePublicGardenVisitors({
        entries: { [peerId]: JSON.stringify(peer) },
        now,
        visitorId: localId,
    });
    assert.deepEqual(result.visitors, [peer]);
});

test('accepts only a short lowercase avatar id, never an account id, number or URL', () => {
    const base = {
        action: 'presence',
        crouchAmount: 0,
        grounded: true,
        headPitch: 0,
        movingSpeed: 1,
        position: [1, 0, 2],
        view: 'overview',
        visitorId: '00000000-0000-4000-8000-000000000001',
        yaw: 0,
    };
    for (const avatar of ['young-farmer-girl', 'ladybug']) {
        assert.equal(
            publicGardenVisitorPresenceBodySchema.safeParse({ ...base, avatar })
                .success,
            true,
            avatar,
        );
    }
    for (const avatar of [
        'https://cdn.gredice.com/avatars/garden-frog.webp',
        '00000000-0000-4000-8000-000000000002',
        'user-42',
        'ana@example.com',
        'Garden Frog',
        'garden--frog',
        '-frog',
        'one-two-three-four-five',
        '',
        'a'.repeat(33),
        42,
    ]) {
        assert.equal(
            publicGardenVisitorPresenceBodySchema.safeParse({ ...base, avatar })
                .success,
            false,
            String(avatar),
        );
    }
});

test('reads entries with fields a newer version adds', () => {
    const peerId = '00000000-0000-4000-8000-000000000002';
    const result = selectActivePublicGardenVisitors({
        entries: { [peerId]: { ...presence(peerId), mood: 'cheerful' } },
        now,
        visitorId: '00000000-0000-4000-8000-000000000001',
    });

    assert.deepEqual(result.visitors, [presence(peerId)]);
    assert.deepEqual(result.staleVisitorIds, []);
});
