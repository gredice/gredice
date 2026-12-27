import {
    claimPostHogErasures,
    type ErasureJob,
    finishPostHogErasure,
    resolvePostHogPerson,
} from '@gredice/storage';
import { z } from 'zod';

const dependencies = {
    claim: claimPostHogErasures,
    resolve: resolvePostHogPerson,
    finish: finishPostHogErasure,
    request: (url: URL, init: RequestInit) => fetch(url, init),
};
type Dependencies = typeof dependencies;

const people = z.object({
    next: z.null(),
    results: z
        .array(
            z.object({
                uuid: z.uuid().optional(),
                id: z.union([z.number(), z.string()]).optional(),
                distinct_ids: z.array(z.string()),
            }),
        )
        .max(1),
});
const receipt = z.object({
    persons_found: z.literal(1),
    persons_deleted: z.number(),
    persons_queued_for_deletion: z.number(),
    events_queued_for_deletion: z.literal(true),
    recordings_queued_for_deletion: z.literal(true),
    deletion_errors: z.array(z.unknown()).length(0),
});
const progress = z.object({
    results: z.array(
        z.object({
            person_uuid: z.uuid(),
            status: z.enum(['pending', 'completed']),
            delete_verified_at: z.string().nullable(),
        }),
    ),
});

async function erase(job: ErasureJob, deps: Dependencies, signal: AbortSignal) {
    const key = process.env.POSTHOG_DELETION_KEY?.trim();
    const project = process.env.POSTHOG_DELETION_PROJECT_ID?.trim();
    if (!key || !project || !/^[1-9]\d*$/.test(project))
        throw new Error('Missing erasure credentials');

    // Keep write credentials away from the ingestion proxy and redirects.
    async function query(path: string, body?: unknown) {
        const url = new URL(
            `https://eu.posthog.com/api/projects/${project}/persons/${path}`,
        );
        const response = await deps.request(url, {
            method: body ? 'POST' : 'GET',
            headers: {
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json',
            },
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store',
            redirect: 'error',
            signal,
        });
        if (response.status !== (body ? 202 : 200))
            throw new Error('Erasure provider rejected request');
        return response.json();
    }

    if (job.personId) {
        const { results } = progress.parse(
            await query(
                `deletion_status/?person_uuid=${job.personId}&status=all`,
            ),
        );
        const current = results.filter(
            (row) => row.person_uuid === job.personId,
        );
        if (current.some((row) => row.status === 'pending')) return 'submitted';
        if (
            current.some(
                (row) => row.status === 'completed' && row.delete_verified_at,
            )
        )
            return 'complete';
        if (job.submittedAt)
            throw new Error('Waiting for provider verification');
    }
    // A previous attempt may have failed between resolving and submitting.
    // Re-check the aliases on every request before deleting a person.
    if (!job.distinctId) throw new Error('Missing erasure target');
    const { results } = people.parse(
        await query(
            `?distinct_id=${encodeURIComponent(job.distinctId)}&limit=2`,
        ),
    );
    const [person] = results;
    if (!person) {
        // Wait out ingestion lag for events captured just before deletion.
        // An interrupted submission must be reconciled via deletion_status.
        if (job.personId) throw new Error('Missing provider confirmation');
        return Date.now() - job.createdAt.getTime() < 120_000
            ? 'recheck'
            : 'complete';
    }
    const personId = z.uuid().parse(person.uuid ?? person.id);
    if (
        person.distinct_ids.length !== 1 ||
        person.distinct_ids[0] !== job.distinctId ||
        (job.personId && job.personId !== personId)
    )
        throw new Error('Ambiguous erasure target');
    await deps.resolve(job, personId);
    const result = receipt.parse(
        await query('bulk_delete/', {
            ids: [personId],
            delete_events: true,
            delete_recordings: true,
            keep_person: false,
        }),
    );
    if (result.persons_deleted + result.persons_queued_for_deletion !== 1)
        throw new Error('Incomplete erasure');
    return 'submitted';
}

// Both entry points use the same short lease. Errors cannot undo a committed
// account deletion, and raw provider messages must never reach request logs.
export async function processPostHogErasures(
    distinctIds?: string[],
    overrides: Partial<Dependencies> = {},
) {
    const deps = { ...dependencies, ...overrides };
    const totals = { complete: 0, submitted: 0, retry: 0, recheck: 0 };
    try {
        const jobs = await deps.claim(distinctIds);
        const signal = AbortSignal.timeout(distinctIds ? 5_000 : 25_000);
        if (
            jobs.some(
                (job) =>
                    Date.now() - job.createdAt.getTime() > 24 * 60 * 60 * 1000,
            )
        ) {
            console.warn('PostHog erasure backlog exceeds one day');
        }
        const results = await Promise.allSettled(
            jobs.map(async (job) => {
                const outcome = await erase(job, deps, signal).catch(
                    () => 'retry' as const,
                );
                await deps.finish(job, outcome);
                totals[outcome]++;
            }),
        );
        totals.retry += results.filter((r) => r.status === 'rejected').length;
    } catch {
        totals.retry++;
    }
    if (totals.retry)
        console.warn('PostHog erasure requires retry', { count: totals.retry });
    return totals;
}
