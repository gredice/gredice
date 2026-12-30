import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import type { ErasureJob } from '@gredice/storage';
import { GET } from '../../app/api/internal/cron/account-erasure/route';
import { processPostHogErasures } from './postHogErasure';

const uuid = randomUUID();
const subject = randomUUID();
const job: ErasureJob = {
    id: randomUUID(),
    distinctId: subject,
    personId: null,
    attempts: 1,
    claimId: randomUUID(),
    createdAt: new Date(),
    dueAt: new Date(),
    submittedAt: null,
};

function mockErasureEnvironment(t: TestContext) {
    const previous = { ...process.env };
    t.after(() => {
        process.env = previous;
    });
    process.env.POSTHOG_DELETION_KEY = 'test-secret';
    process.env.POSTHOG_DELETION_PROJECT_ID = '42';
    return t.mock.method(console, 'warn', () => {});
}

test('erasure worker follows provider confirmation without logging identities', async (t) => {
    const warn = mockErasureEnvironment(t);
    const receipt = {
        persons_found: 1,
        persons_queued_for_deletion: 1,
        persons_deleted: 0,
        events_queued_for_deletion: true,
        recordings_queued_for_deletion: true,
        deletion_errors: [],
    };
    const person = { uuid, distinct_ids: [subject] };
    const lookup = { next: null, results: [person] };
    const checkpoint = { ...job, personId: uuid };
    const submitted = {
        ...checkpoint,
        distinctId: null,
        submittedAt: new Date(),
    };
    const pending = {
        person_uuid: uuid,
        status: 'pending',
        delete_verified_at: null,
    };
    const done = {
        ...pending,
        status: 'completed',
        delete_verified_at: new Date().toISOString(),
    };
    async function run(
        row: ErasureJob,
        expected: string,
        responses: Response[],
        steps: string[],
    ) {
        const seen: string[] = [];
        const result = await processPostHogErasures([subject], {
            claim: async (ids) => {
                assert.deepEqual(ids, [subject]);
                return [row];
            },
            resolve: async (j, id) => {
                assert.equal(j, row);
                assert.equal(id, uuid);
                seen.push('checkpoint');
            },
            finish: async (j, status) => {
                assert.equal(j, row);
                seen.push(status);
            },
            request: async (url, init) => {
                assert.ok(
                    url.href.startsWith(
                        'https://eu.posthog.com/api/projects/42/persons/',
                    ),
                );
                assert.equal(init.redirect, 'error');
                assert.equal(
                    new Headers(init.headers).get('authorization'),
                    'Bearer test-secret',
                );
                if (init.method === 'POST') {
                    assert.ok(url.pathname.endsWith('/bulk_delete/'));
                    assert.deepEqual(JSON.parse(String(init.body)), {
                        ids: [uuid],
                        delete_events: true,
                        delete_recordings: true,
                        keep_person: false,
                    });
                    seen.push('submit');
                } else if (url.pathname.endsWith('/deletion_status/')) {
                    assert.equal(init.method, 'GET');
                    assert.equal(url.searchParams.get('person_uuid'), uuid);
                    assert.equal(url.searchParams.get('status'), 'all');
                    seen.push('poll');
                } else {
                    assert.equal(url.searchParams.get('distinct_id'), subject);
                    seen.push('lookup');
                }
                const r = responses.shift();
                if (!r) throw Error('unexpected provider request');
                return r;
            },
        });
        assert.deepEqual(seen, [...steps, expected]);
        assert.equal(responses.length, 0);
        assert.equal(
            Object.entries(result).find(([, v]) => v === 1)?.[0],
            expected,
        );
    }
    const ok = (body: unknown) => Response.json(body);
    const accepted = (body: unknown) => Response.json(body, { status: 202 });
    await run(job, 'recheck', [ok({ next: null, results: [] })], ['lookup']);
    await run(
        { ...job, createdAt: new Date(Date.now() - 130_000) },
        'complete',
        [ok({ next: null, results: [] })],
        ['lookup'],
    );
    await run(
        checkpoint,
        'retry',
        [
            ok({ results: [] }),
            ok({
                ...lookup,
                results: [{ ...person, distinct_ids: [subject, randomUUID()] }],
            }),
        ],
        ['poll', 'lookup'],
    );
    await run(
        job,
        'submitted',
        [ok(lookup), accepted(receipt)],
        ['lookup', 'checkpoint', 'submit'],
    );
    await run(
        checkpoint,
        'submitted',
        [ok({ results: [] }), ok(lookup), accepted(receipt)],
        ['poll', 'lookup', 'checkpoint', 'submit'],
    );
    await run(checkpoint, 'submitted', [ok({ results: [pending] })], ['poll']);
    await run(submitted, 'complete', [ok({ results: [done] })], ['poll']);
    await run(
        submitted,
        'submitted',
        [ok({ results: [done, pending] })],
        ['poll'],
    );
    await run(submitted, 'retry', [ok({ results: [] })], ['poll']);
    await run(
        checkpoint,
        'retry',
        [ok({ results: [{ ...done, delete_verified_at: null }] })],
        ['poll'],
    );
    await run(
        submitted,
        'retry',
        [ok({ results: [done, { ...done, delete_verified_at: null }] })],
        ['poll'],
    );
    for (const delete_verified_at of [null, 'not-a-timestamp']) {
        await run(
            submitted,
            'retry',
            [ok({ results: [{ ...done, delete_verified_at }] })],
            ['poll'],
        );
    }
    await run(
        submitted,
        'retry',
        [ok({ results: [{ ...done, person_uuid: randomUUID() }] })],
        ['poll'],
    );
    await run(
        job,
        'retry',
        [
            ok({
                ...lookup,
                results: [{ ...person, distinct_ids: [subject, randomUUID()] }],
            }),
        ],
        ['lookup'],
    );
    await run(
        job,
        'retry',
        [
            ok(lookup),
            accepted({ ...receipt, deletion_errors: [{ person_uuid: uuid }] }),
        ],
        ['lookup', 'checkpoint', 'submit'],
    );
    await run(
        job,
        'retry',
        [new Response(subject, { status: 429 })],
        ['lookup'],
    );
    delete process.env.POSTHOG_DELETION_KEY;
    await run(job, 'retry', [], []);
    assert.ok(warn.mock.calls.length > 0);
    for (const call of warn.mock.calls)
        assert.deepEqual(call.arguments, [
            'PostHog erasure requires retry',
            { count: 1 },
        ]);
    process.env.CRON_SECRET = 'test-cron';
    assert.equal((await GET(new Request('https://example.test/'))).status, 401);
});

test('submitted erasures allow a full eligible weekend before warning', async (t) => {
    const warn = mockErasureEnvironment(t);
    t.mock.timers.enable({
        apis: ['Date'],
        now: Date.parse('2026-12-29T08:00:00Z'),
    });
    const submitted = {
        ...job,
        distinctId: null,
        personId: uuid,
        createdAt: new Date('2026-12-27T20:00:00Z'),
        submittedAt: new Date('2026-12-27T20:00:00Z'),
        attempts: 9,
    };
    async function poll(
        rows: ErasureJob[],
        status: 'pending' | 'completed' = 'pending',
    ) {
        const expected = status === 'completed' ? 'complete' : 'submitted';
        const totals = await processPostHogErasures(undefined, {
            claim: async () => rows,
            request: async (url, init) => {
                assert.equal(init.method, 'GET');
                assert.ok(url.pathname.endsWith('/deletion_status/'));
                return Response.json({
                    results: [
                        {
                            person_uuid: url.searchParams.get('person_uuid'),
                            status,
                            delete_verified_at:
                                status === 'completed'
                                    ? new Date().toISOString()
                                    : null,
                        },
                    ],
                });
            },
            finish: async (_, outcome) => {
                assert.equal(outcome, expected);
            },
        });
        assert.equal(totals[expected], rows.length);
        assert.equal(totals.retry, 0);
    }

    await poll([submitted]);
    t.mock.timers.setTime(Date.parse('2027-01-03T23:59:59Z'));
    await poll([submitted]);
    t.mock.timers.setTime(Date.parse('2027-01-04T00:00:00Z'));
    await poll([submitted], 'completed');
    const missedCutoff = {
        ...submitted,
        personId: randomUUID(),
        submittedAt: new Date('2026-12-31T00:00:01Z'),
    };
    await poll([missedCutoff]);
    assert.equal(warn.mock.callCount(), 0);

    const atCutoff = {
        ...submitted,
        personId: randomUUID(),
        submittedAt: new Date('2026-12-31T00:00:00Z'),
    };
    await poll([submitted, atCutoff, missedCutoff]);
    assert.deepEqual(
        warn.mock.calls.map((call) => call.arguments),
        [['PostHog erasure still pending after weekend batch', { count: 2 }]],
    );
});

test('failed polls warn immediately and only stalled submissions trigger the one-day alert', async (t) => {
    const warn = mockErasureEnvironment(t);
    const createdAt = new Date(Date.now() - 36 * 3_600_000);
    const submitted = {
        ...job,
        distinctId: null,
        personId: uuid,
        createdAt,
        submittedAt: createdAt,
    };
    const totals = await processPostHogErasures(undefined, {
        claim: async () => [job, { ...job, createdAt }, submitted],
        request: async () => new Response(subject, { status: 429 }),
        finish: async () => {},
    });
    assert.deepEqual(totals, {
        complete: 0,
        submitted: 0,
        retry: 3,
        recheck: 0,
    });
    assert.deepEqual(
        warn.mock.calls.map((call) => call.arguments),
        [
            ['PostHog erasure backlog exceeds one day', { count: 1 }],
            ['PostHog erasure requires retry', { count: 3 }],
        ],
    );
});
