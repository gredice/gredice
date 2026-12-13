import assert from 'node:assert/strict';
import test from 'node:test';
import { socialProviderDefinitions } from '../../src/social/providers/definitions.ts';
import { socialProviderEnvVar } from '../../src/social/providers/setupAccess.ts';
import { sanitizeProviderErrorDetails } from '../../src/social/socialPublishingQueue.ts';
import * as actions from './socialPublishActions.ts';
import { publishSocialBatch } from './socialPublishBatch.ts';
import {
    normalizePayload,
    type SocialPublishTarget,
    type ValidatedPayload,
    validatePayload,
    validateSubmission,
} from './socialPublishPayload.ts';

const objectiveProviderRequirements = [
    { provider: 'reddit', postTypes: ['text', 'link'] },
    { provider: 'instagram', postTypes: ['image', 'video', 'reel', 'story'] },
    {
        provider: 'facebook',
        postTypes: ['text', 'link', 'image', 'video', 'reel', 'story'],
    },
    { provider: 'google_business', postTypes: ['text', 'link', 'image'] },
    { provider: 'x', postTypes: ['text', 'link', 'image', 'video'] },
    { provider: 'tiktok', postTypes: ['image', 'video', 'reel', 'carousel'] },
    {
        provider: 'threads',
        postTypes: ['text', 'link', 'image', 'video', 'carousel'],
    },
    { provider: 'linkedin', postTypes: ['text', 'link', 'image', 'video'] },
    { provider: 'whatsapp', postTypes: ['text', 'image', 'video'] },
] as const;

const providerValidationCases = [
    {
        provider: 'reddit',
        destination: 'r/gardening',
        postType: 'text',
        title: 'Title',
        body: 'Body',
    },
    {
        provider: 'instagram',
        destination: '17841400000000000',
        postType: 'story',
        body: 'Story caption',
        mediaUrls: 'https://gredice.com/story.jpg',
    },
    {
        provider: 'facebook',
        destination: '1234567890',
        postType: 'story',
        body: 'Story caption',
        mediaUrls: 'https://gredice.com/story.jpg',
    },
    {
        provider: 'google_business',
        destination: 'accounts/1/locations/2',
        postType: 'image',
        body: 'Business update',
        mediaUrls: 'https://gredice.com/location.jpg',
    },
    {
        provider: 'x',
        destination: '@gredice',
        postType: 'video',
        body: 'Video update',
        mediaUrls: 'https://gredice.com/video.mp4',
    },
    {
        provider: 'tiktok',
        destination: '@gredice',
        postType: 'reel',
        body: 'Reel caption',
        mediaUrls: 'https://gredice.com/reel.mp4',
    },
    {
        provider: 'threads',
        destination: 'me',
        postType: 'image',
        body: 'Image update',
        mediaUrls: 'https://gredice.com/thread.jpg',
    },
    {
        provider: 'linkedin',
        destination: 'urn:li:organization:123456',
        postType: 'video',
        body: 'Company video',
        mediaUrls: 'https://gredice.com/linkedin-video.mp4',
    },
    {
        provider: 'whatsapp',
        destination: '385911234567',
        postType: 'text',
        body: 'WhatsApp message',
    },
] as const;

test('validatePayload rejects missing required fields', () => {
    const payload = normalizePayload(new FormData());
    const result = validatePayload(payload);
    assert.equal(result.ok, false);
    if (!result.ok) {
        assert.equal(result.state.errorCode, 'invalid_payload');
    }
});

test('validatePayload accepts valid text publish payload', () => {
    const formData = new FormData();
    formData.set('provider', 'reddit');
    formData.set('providerAccountKey', 'default');
    formData.set('destination', 'r/gardening');
    formData.set('postType', 'text');
    formData.set('title', 'Title');
    formData.set('body', 'Body');
    formData.set('submissionToken', 'submission-token-123');
    formData.set('intent', 'publish');

    const payload = normalizePayload(formData);
    const result = validatePayload(payload);
    assert.equal(result.ok, true);
    if (result.ok) {
        assert.equal(result.payload.destination, 'gardening');
    }
});

test('provider definitions cover every requested social network and post type', () => {
    for (const requirement of objectiveProviderRequirements) {
        const definition = socialProviderDefinitions.find(
            (providerDefinition) =>
                providerDefinition.name === requirement.provider,
        );
        assert.ok(definition, `Missing ${requirement.provider} provider`);
        for (const postType of requirement.postTypes) {
            assert.ok(
                definition.supportedPostTypes.some(
                    (supportedPostType) => supportedPostType === postType,
                ),
                `${requirement.provider} missing ${postType} support`,
            );
        }
    }
});

test('validatePayload accepts representative payloads for every requested provider', () => {
    for (const validationCase of providerValidationCases) {
        const formData = new FormData();
        formData.set('provider', validationCase.provider);
        formData.set('providerAccountKey', 'default');
        formData.set('destination', validationCase.destination);
        formData.set('postType', validationCase.postType);
        formData.set(
            'title',
            'title' in validationCase ? validationCase.title : '',
        );
        formData.set(
            'body',
            'body' in validationCase ? validationCase.body : '',
        );
        formData.set(
            'mediaUrls',
            'mediaUrls' in validationCase ? validationCase.mediaUrls : '',
        );
        formData.set('url', '');
        formData.set(
            'submissionToken',
            `submission-token-${validationCase.provider}`,
        );
        formData.set('intent', 'queue');

        const payload = normalizePayload(formData);
        const result = validatePayload(payload);
        assert.equal(result.ok, true, validationCase.provider);
    }
});

test('validatePayload accepts queued Instagram story with media', () => {
    const formData = new FormData();
    formData.set('provider', 'instagram');
    formData.set('providerAccountKey', 'default');
    formData.set('destination', '@gredice');
    formData.set('postType', 'story');
    formData.set('body', 'Story caption');
    formData.set('mediaUrls', 'https://gredice.com/story.jpg');
    formData.set('submissionToken', 'submission-token-456');
    formData.set('intent', 'queue');

    const payload = normalizePayload(formData);
    const result = validatePayload(payload);
    assert.equal(result.ok, true);
    if (result.ok) {
        assert.equal(result.payload.provider, 'instagram');
        assert.equal(result.payload.postType, 'story');
        assert.equal(result.payload.mediaUrls[0]?.type, 'image');
    }
});

test('validatePayload rejects unsupported provider post type pair', () => {
    const formData = new FormData();
    formData.set('provider', 'reddit');
    formData.set('providerAccountKey', 'default');
    formData.set('destination', 'r/gardening');
    formData.set('postType', 'story');
    formData.set('title', 'Title');
    formData.set('mediaUrls', 'https://gredice.com/story.jpg');
    formData.set('submissionToken', 'submission-token-789');
    formData.set('intent', 'queue');

    const payload = normalizePayload(formData);
    const result = validatePayload(payload);
    assert.equal(result.ok, false);
    if (!result.ok) {
        assert.equal(result.state.errorCode, 'invalid_payload');
    }
});

test('validatePayload rejects video and reel posts without video media', () => {
    for (const postType of ['video', 'reel']) {
        const formData = new FormData();
        formData.set('provider', postType === 'reel' ? 'tiktok' : 'x');
        formData.set('providerAccountKey', 'default');
        formData.set('destination', '@gredice');
        formData.set('postType', postType);
        formData.set('body', 'Caption');
        formData.set('mediaUrls', 'https://gredice.com/photo.jpg');
        formData.set('submissionToken', `submission-token-${postType}`);
        formData.set('intent', 'queue');

        const payload = normalizePayload(formData);
        const result = validatePayload(payload);
        assert.equal(result.ok, false, postType);
        if (!result.ok) {
            assert.equal(result.state.errorCode, 'invalid_payload');
        }
    }
});

test('validatePayload requires multiple media items for carousel posts', () => {
    const formData = new FormData();
    formData.set('provider', 'instagram');
    formData.set('providerAccountKey', 'default');
    formData.set('destination', '@gredice');
    formData.set('postType', 'carousel');
    formData.set('body', 'Carousel caption');
    formData.set('mediaUrls', 'https://gredice.com/photo.jpg');
    formData.set('submissionToken', 'submission-token-carousel');
    formData.set('intent', 'queue');

    const payload = normalizePayload(formData);
    const result = validatePayload(payload);
    assert.equal(result.ok, false);

    formData.set(
        'mediaUrls',
        'https://gredice.com/photo-1.jpg\nhttps://gredice.com/photo-2.jpg',
    );
    const validPayload = normalizePayload(formData);
    const validResult = validatePayload(validPayload);
    assert.equal(validResult.ok, true);
});

test('validatePayload requires future scheduled time for scheduled posts', () => {
    const formData = new FormData();
    formData.set('provider', 'linkedin');
    formData.set('providerAccountKey', 'default');
    formData.set('destination', 'Gredice');
    formData.set('postType', 'text');
    formData.set('body', 'Scheduled update');
    formData.set('scheduledAt', '2040-01-01T10:00');
    formData.set('submissionToken', 'submission-token-999');
    formData.set('intent', 'schedule');

    const payload = normalizePayload(formData);
    const result = validatePayload(
        payload,
        new Date('2039-01-01T00:00:00.000Z'),
    );
    assert.equal(result.ok, true);

    formData.set('scheduledAt', '2020-01-01T10:00');
    const pastPayload = normalizePayload(formData);
    const pastResult = validatePayload(
        pastPayload,
        new Date('2039-01-01T00:00:00.000Z'),
    );
    assert.equal(pastResult.ok, false);
});

test('sanitizeProviderErrorDetails strips sensitive fields', () => {
    const sanitized = sanitizeProviderErrorDetails({
        status: 403,
        reason: 'blocked',
        providerErrorId: 'x',
        accessToken: 'secret',
    });
    assert.deepEqual(sanitized, {
        status: 403,
        reason: 'blocked',
        providerErrorId: 'x',
    });
});

test('the social publish server action module only exports async functions at runtime', () => {
    for (const [name, action] of Object.entries(actions)) {
        assert.equal(action.constructor.name, 'AsyncFunction', name);
    }
});

const instagram: SocialPublishTarget = {
    id: 'ig',
    provider: 'instagram',
    accountId: 7,
    providerAccountKey: 'brand-main',
    destination: '12345',
    postType: 'image',
};
const reddit: SocialPublishTarget = {
    id: 'rd',
    provider: 'reddit',
    providerAccountKey: 'manual',
    destination: 'r/gardening',
    postType: 'text',
    mediaUrls: '',
};

function submission(targets: unknown[]) {
    const data = new FormData();
    data.set('targets', JSON.stringify(targets));
    data.set('submissionToken', 'one-token-for-all');
    data.set('intent', 'queue');
    data.set('body', 'Prva berba');
    data.set('title', 'Berba');
    data.set('mediaUrls', 'https://example.com/slika.jpg');
    return data;
}

test('direct Facebook Stories accept one photo or video', () => {
    const story = { ...instagram, provider: 'facebook', postType: 'story' };
    assert.ok(validateSubmission(submission([story])).ok);
    assert.ok(
        validateSubmission(
            submission([
                { ...story, mediaUrls: 'https://example.com/clip.mp4' },
            ]),
        ).ok,
    );
    assert.equal(
        validateSubmission(
            submission([
                {
                    ...story,
                    mediaUrls:
                        'https://example.com/a.jpg\nhttps://example.com/b.jpg',
                },
            ]),
        ).ok,
        false,
    );
});

test('targets inherit shared fields and can override or clear them independently', () => {
    const data = submission([
        instagram,
        { ...reddit, body: 'Nova berba', title: 'Vrt', url: '' },
    ]);
    data.set('url', 'https://example.com/');
    data.set('intent', 'schedule');
    data.set('scheduledAt', '2040-02-01T10:00:00Z');
    const result = validateSubmission(data, new Date('2039-01-01'));
    assert.ok(result.ok);
    const [image, text] = result.targets.map((target) => target.payload);
    assert.equal(image.body, 'Prva berba');
    assert.equal(image.title, 'Berba');
    assert.equal(image.url, 'https://example.com/');
    assert.deepEqual(image.mediaUrls, [
        { url: 'https://example.com/slika.jpg', type: 'image' },
    ]);
    assert.equal(text.title, 'Vrt');
    assert.equal(text.destination, 'gardening');
    assert.equal(text.body, 'Nova berba');
    assert.equal(text.url, '');
    assert.deepEqual(text.mediaUrls, []);
    assert.deepEqual(text.scheduledAtDate, new Date('2040-02-01T10:00:00Z'));
    assert.deepEqual(text.scheduledAtDate, image.scheduledAtDate);
});

test('rejects invalid batches and normalized duplicates without falling back to the single form', () => {
    const data = submission([instagram]);
    data.set('provider', 'instagram');
    data.set('providerAccountKey', 'default');
    data.set('postType', 'image');
    data.set('destination', '12345');
    for (const raw of [
        'invalid',
        'null',
        '[]',
        '{}',
        '[null]',
        JSON.stringify(
            Array.from({ length: 21 }, (_, i) => ({
                ...reddit,
                id: String(i),
                destination: String(i),
            })),
        ),
        JSON.stringify([{ ...instagram, accountId: '7' }]),
        JSON.stringify([{ ...instagram, body: {} }]),
        JSON.stringify([instagram, { ...reddit, id: 'ig' }]),
        JSON.stringify([
            reddit,
            { ...reddit, id: 'other', destination: 'Gardening' },
        ]),
        JSON.stringify([
            instagram,
            { ...instagram, id: 'other', providerAccountKey: 'BRAND_MAIN' },
        ]),
    ]) {
        data.set('targets', raw);
        assert.equal(validateSubmission(data).ok, false);
    }
    data.delete('targets');
    assert.ok(validateSubmission(data).ok);
});

test('one invalid target stops every write and identifies the channel before reserving a token', async () => {
    for (const target of [
        { ...instagram, postType: 'video' },
        { ...instagram, destination: '@not-an-id' },
        { ...instagram, destination: '54321' },
        { ...instagram, accountId: 8 },
        { ...instagram, providerAccountKey: 'gone' },
        {
            ...instagram,
            accountId: undefined,
            providerAccountKey: 'BRAND_MAIN',
        },
        { ...instagram, providerAccountKey: 'inactive', accountId: undefined },
    ]) {
        const result = await publishSocialBatch(submission([reddit, target]), {
            listAccounts: async () => [
                {
                    ...instagram,
                    id: 7,
                    allowedDestinations: ['12345'],
                    status: 'active',
                },
                {
                    ...instagram,
                    id: 9,
                    providerAccountKey: 'inactive',
                    allowedDestinations: null,
                    status: 'disabled',
                },
            ],
            reserve: async () => assert.fail('Unexpected reservation'),
            save: async () => assert.fail('Unexpected write'),
        });
        assert.equal(result.errorCode, 'invalid_payload');
        assert.equal(result.targetId, 'ig');
        assert.equal(result.results, undefined);
    }
});

test('a partial send reports outcomes in target order and blocks a replay on the same token', async () => {
    const data = submission([
        instagram,
        reddit,
        { ...reddit, id: 'other', destination: 'gardens' },
    ]);
    data.set('intent', 'publish');
    const tokens = new Set<string>();
    const sent: string[] = [];
    const publish = () =>
        publishSocialBatch(data, {
            listAccounts: async () => [
                {
                    ...instagram,
                    id: 7,
                    status: 'active',
                    allowedDestinations: ['12345'],
                },
            ],
            reserve: async (token) => {
                if (tokens.has(token)) return false;
                tokens.add(token);
                return true;
            },
            save: async ({ destination }: ValidatedPayload) => {
                sent.push(destination);
                if (destination === 'gardens') throw new Error('private');
                if (destination === 'gardening')
                    return {
                        ok: false,
                        errorCode: 'provider_error',
                        socialPostId: 12,
                        message: 'Odbijeno',
                    };
                return {
                    ok: true,
                    socialPostId: 11,
                    status: 'published',
                    message: 'Objavljeno',
                };
            },
        });
    const result = await publish();
    assert.equal(result.ok, false);
    assert.deepEqual(
        result.results?.map(({ id, ok, socialPostId }) => [
            id,
            ok,
            socialPostId,
        ]),
        [
            ['ig', true, 11],
            ['rd', false, 12],
            ['other', false, undefined],
        ],
    );
    assert.ok(result.results?.[2].uncertain);
    assert.doesNotMatch(JSON.stringify(result), /private/);
    assert.equal((await publish()).errorCode, 'duplicate_submission');
    assert.deepEqual(sent.sort(), ['12345', 'gardening', 'gardens']);
});

test('different handles cannot duplicate a post on the same authenticated X profile', async () => {
    const first = {
        ...reddit,
        provider: 'x',
        destination: '@vrt',
        providerAccountKey: 'testprofile',
    };
    const original = process.env.SOCIAL_PROVIDER_X_TESTPROFILE_ACCESS_TOKEN;
    try {
        process.env.SOCIAL_PROVIDER_X_TESTPROFILE_ACCESS_TOKEN =
            'fixture-token';
        const result = await publishSocialBatch(
            submission([
                first,
                { ...first, id: 'second', destination: '@berba' },
            ]),
            {
                listAccounts: async () => [],
                reserve: async () => assert.fail('Unexpected reservation'),
                save: async () => assert.fail('Unexpected write'),
            },
        );
        assert.equal(result.targetId, 'second');
        assert.equal(result.errorCode, 'invalid_payload');
        assert.doesNotMatch(JSON.stringify(result), /fixture-token/);
    } finally {
        if (original === undefined)
            delete process.env.SOCIAL_PROVIDER_X_TESTPROFILE_ACCESS_TOKEN;
        else process.env.SOCIAL_PROVIDER_X_TESTPROFILE_ACCESS_TOKEN = original;
    }
});

test('one Buffer batch accepts a Facebook photo story and rejects a Meta route mismatch before writes', async (t) => {
    const providerAccountKey = 'batch-fixture';
    const targets: SocialPublishTarget[] = [
        {
            id: 'tt',
            provider: 'tiktok',
            providerAccountKey,
            destination: '@vrt',
            postType: 'image',
        },
        {
            id: 'ig',
            provider: 'instagram',
            providerAccountKey,
            destination: 'buffer:aaaaaaaaaaaaaaaaaaaaaaaa',
            postType: 'image',
        },
        {
            id: 'fb',
            provider: 'facebook',
            providerAccountKey,
            destination: 'buffer:bbbbbbbbbbbbbbbbbbbbbbbb',
            postType: 'story',
        },
    ];
    for (const { provider, destination } of targets) {
        for (const [field, value] of Object.entries({
            PUBLISH_VIA: 'buffer',
            ALLOWED_DESTINATIONS: destination,
            DEFAULT_DESTINATION: '',
        })) {
            const key = socialProviderEnvVar(
                provider,
                field,
                providerAccountKey,
            );
            const original = process.env[key];
            t.after(() => {
                if (original === undefined) delete process.env[key];
                else process.env[key] = original;
            });
            process.env[key] = value;
        }
    }

    const saved: ValidatedPayload[] = [];
    let reservations = 0;
    const publish = () =>
        publishSocialBatch(submission(targets), {
            listAccounts: async () => [],
            reserve: async () => ++reservations === 1,
            save: async (payload) => {
                saved.push(payload);
                return { ok: true, message: 'U redu' };
            },
        });
    const result = await publish();
    assert.ok(result.ok);
    assert.deepEqual(
        saved.map(({ destination }) => destination).sort(),
        targets.map(({ destination }) => destination).sort(),
    );
    const story = saved.find(({ provider }) => provider === 'facebook');
    assert.equal(story?.postType, 'story');
    assert.equal(story?.mediaUrls[0]?.type, 'image');

    // Keep the channel allowlisted so the route itself must reject the Buffer ID.
    process.env[
        socialProviderEnvVar('instagram', 'PUBLISH_VIA', providerAccountKey)
    ] = 'direct';
    const mismatch = await publish();
    assert.equal(mismatch.errorCode, 'invalid_payload');
    assert.equal(mismatch.targetId, 'ig');
    assert.equal(reservations, 1);
    assert.equal(saved.length, 3);
});
