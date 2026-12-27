import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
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

test('erasure worker follows provider confirmation without logging identities', async (t) => {
    const previous = { ...process.env };
    t.after(() => {
        process.env = previous;
    });
    process.env.POSTHOG_DELETION_KEY = 'test-secret';
    process.env.POSTHOG_DELETION_PROJECT_ID = '42';
    const warn = t.mock.method(console, 'warn', () => {});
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
                    assert.equal(url.searchParams.get('person_uuid'), uuid);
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
