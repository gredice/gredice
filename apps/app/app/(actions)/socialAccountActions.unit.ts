import assert from 'node:assert/strict';
import test from 'node:test';
import * as actions from './socialAccountActions.ts';
import {
    normalizeAccountPayload,
    validateAccountPayload,
} from './socialAccountPayload.ts';

test('validateAccountPayload accepts active social account', () => {
    const formData = new FormData();
    formData.set('provider', 'instagram');
    formData.set('providerAccountKey', 'brand-main');
    formData.set('label', 'Gredice Instagram');
    formData.set('handle', '@gredice');
    formData.set('externalAccountId', '17841400000000000');
    formData.set('defaultDestination', '17841400000000000');
    formData.set('allowedDestinations', '17841400000000000');
    formData.set(
        'credentialReference',
        'SOCIAL_PROVIDER_INSTAGRAM_ACCESS_TOKEN',
    );
    formData.set('status', 'active');

    const payload = normalizeAccountPayload(formData);
    const result = validateAccountPayload(payload);

    assert.equal(result.ok, true);
    if (result.ok) {
        assert.equal(result.payload.provider, 'instagram');
        assert.equal(result.payload.externalAccountId, '17841400000000000');
        assert.deepEqual(result.payload.allowedDestinations, [
            '17841400000000000',
        ]);
    }
});

test('validateAccountPayload rejects invalid provider account key', () => {
    const formData = new FormData();
    formData.set('provider', 'threads');
    formData.set('providerAccountKey', 'bad key');
    formData.set('label', 'Threads');
    formData.set('defaultDestination', '@gredice');
    formData.set('status', 'active');

    const payload = normalizeAccountPayload(formData);
    const result = validateAccountPayload(payload);

    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.state.errorCode, 'invalid_payload');
});

function socialSetup(provider: string, destination: string, allowed = '') {
    const data = new FormData();
    data.set('provider', provider);
    data.set('providerAccountKey', 'brand-main');
    data.set('label', 'Gredice');
    data.set('status', 'active');
    data.set('defaultDestination', destination);
    data.set('allowedDestinations', allowed);
    return normalizeAccountPayload(data);
}

test('normalizes pasted values without converting long identifiers to numbers', () => {
    for (const [provider, input, expected] of [
        ['reddit', 'https://www.reddit.com/r/gardening/', 'gardening'],
        ['whatsapp', '+385 (91) 123-4567', '385911234567'],
        ['instagram', '17841400000000001', '17841400000000001'],
        ['facebook', '123456789', '123456789'],
        [
            'facebook',
            'https://publish.buffer.com/channels/1234567890abcdef12345678/settings',
            'buffer:1234567890abcdef12345678',
        ],
        [
            'instagram',
            'https://publish.buffer.com/channels/0123456789abcdef12345678/schedule',
            'buffer:0123456789abcdef12345678',
        ],
        [
            'google_business',
            'accounts/123/locations/456',
            'accounts/123/locations/456',
        ],
        ['threads', 'me', 'me'],
        ['linkedin', 'urn:li:person:abc-123', 'urn:li:person:abc-123'],
        ['tiktok', 'https://www.tiktok.com/@gredice/', '@gredice'],
        ['x', 'https://x.com/gredice?s=21', '@gredice'],
        ['reddit', 'reddit.com/r/gardening/', 'gardening'],
        ['tiktok', 'https://www.tiktok.com/@gredice?lang=hr', '@gredice'],
    ]) {
        const result = validateAccountPayload(
            socialSetup(provider, input, `${input},\n${expected}`),
        );
        assert.ok(result.ok, provider);
        assert.equal(result.payload.defaultDestination, expected);
        assert.deepEqual(result.payload.allowedDestinations, [expected]);
    }
});

test('rejects invalid destinations, mistakes in the list and conflicting defaults', () => {
    for (const [provider, destination, allowed] of [
        ['instagram', '@gredice', ''],
        [
            'instagram',
            'https://example.com/channels/1234567890abcdef12345678/settings',
            '',
        ],
        [
            'facebook',
            'buffer:1234567890abcdef12345678',
            'buffer:1234567890abcdef12345678,1234',
        ],
        ['facebook', 'https://facebook.com/gredice', ''],
        ['google_business', 'accounts/123/locations/', ''],
        ['threads', '@gredice', ''],
        ['linkedin', 'company/123', ''],
        ['whatsapp', '+', '385911234567'],
        ['reddit', 'r/gardening', 'gardening,https://example.com'],
        ['reddit', 'r/gardening', 'r/gredice'],
        ['x', 'https://x.com/gredice/status/1', ''],
        ['tiktok', 'https://example.com/gredice', ''],
    ]) {
        const result = validateAccountPayload(
            socialSetup(provider, destination, allowed),
        );
        assert.equal(result.ok, false, provider);
    }
    const listOnly = validateAccountPayload(
        socialSetup('reddit', '', 'r/test'),
    );
    assert.ok(listOnly.ok);
    assert.deepEqual(listOnly.payload.allowedDestinations, ['test']);
});

test('preserves legacy destinations on unrelated edits and checks the account identity', () => {
    const payload = { ...socialSetup('tiktok', 'old account label'), id: 33 };
    const existing = {
        ...payload,
        provider: 'tiktok',
        status: 'disabled',
        allowedDestinations: null,
        providerMetadata: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    } as const;
    assert.ok(validateAccountPayload(payload, existing).ok);
    assert.equal(
        validateAccountPayload(
            { ...payload, providerAccountKey: 'other' },
            existing,
        ).ok,
        false,
    );
    assert.equal(
        validateAccountPayload({ ...payload, provider: 'instagram' }, existing)
            .ok,
        false,
    );
    assert.equal(
        validateAccountPayload(
            { ...payload, defaultDestination: '@invalid handle' },
            existing,
        ).ok,
        false,
    );
});

test('the social account server action module only exports async functions at runtime', () => {
    for (const [name, action] of Object.entries(actions)) {
        assert.equal(action.constructor.name, 'AsyncFunction', name);
    }
});
