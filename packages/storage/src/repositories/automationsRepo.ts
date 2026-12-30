import 'server-only';

import { createHash } from 'node:crypto';
import { cursorCodec, cursorPage } from '@gredice/js/pagination';
import {
    and,
    asc,
    desc,
    eq,
    getTableColumns,
    gt,
    inArray,
    lte,
    or,
    sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { signalDueWork } from '../dueWork';
import {
    type AutomationDefinitionStatus,
    type AutomationGraph,
    type AutomationGraphNode,
    type AutomationJsonObject,
    type AutomationModuleKind,
    type AutomationRunSource,
    type AutomationRunStatus,
    type AutomationStepStatus,
    automationDefinitions,
    automationEventCursors,
    automationRunSteps,
    automationRuns,
    emptyAutomationGraph,
    events,
    type SelectAutomationDefinition,
    type SelectAutomationRun,
    type SelectAutomationRunStep,
} from '../schema';
import { storage } from '../storage';
import { changesNothing, matchesVersion, nextVersion } from './recordVersion';

type DatabaseClient = ReturnType<typeof storage>;
type DomainEventRow = typeof events.$inferSelect;

const defaultCursorKey = 'domain-events';
const defaultRunLimit = 50;
const defaultRunMaxAttempts = 3;
const automationDefinitionAdvisoryLockNamespace = 707_001;

export const defaultAutomationMaxConcurrentRuns = 1;
export const maxAutomationMaxConcurrentRuns = 25;

export type AutomationDefinitionInput = {
    key: string;
    name: string;
    description?: string | null;
    status?: AutomationDefinitionStatus;
    maxConcurrentRuns?: number;
    graph?: AutomationGraph;
    metadata?: AutomationJsonObject;
    createdByUserId?: string | null;
    updatedByUserId?: string | null;
    preserveExistingStatus?: boolean;
};

export type AutomationDefinitionUpdate = Partial<
    Omit<
        AutomationDefinitionInput,
        'key' | 'createdByUserId' | 'preserveExistingStatus'
    >
> & {
    key?: string;
    /** The version the caller loaded. A newer definition is then left alone. */
    expectedUpdatedAt?: Date;
    /** The status next to a whole definition. Only compared, never written. */
    expectedStatus?: AutomationDefinitionStatus;
};

export type CreateAutomationRunInput = {
    automationDefinition: SelectAutomationDefinition;
    source: AutomationRunSource;
    sourceEvent?: DomainEventRow | null;
    sourceEventType?: string | null;
    sourceAggregateId?: string | null;
    parentRunId?: number | null;
    dryRun?: boolean;
    input?: AutomationJsonObject;
    manualRequestedByUserId?: string | null;
    maxAttempts?: number;
    nextRunAt?: Date;
};

export type CompleteAutomationRunInput = {
    id: number;
    status: Extract<AutomationRunStatus, 'succeeded' | 'skipped' | 'failed'>;
    output?: AutomationJsonObject;
    errorCode?: string | null;
    errorMessage?: string | null;
    retryAt?: Date | null;
};

export type RetryFailedAutomationRunInput = {
    id: number;
    manualRequestedByUserId?: string | null;
    retryAt?: Date;
};

export type RecordAutomationRunStepInput = {
    runId: number;
    nodeId: string;
    moduleKey: string;
    moduleKind: AutomationModuleKind;
    status: AutomationStepStatus;
    input?: AutomationJsonObject;
    output?: AutomationJsonObject;
    errorCode?: string | null;
    errorMessage?: string | null;
    startedAt?: Date | null;
    completedAt?: Date | null;
};

function normalizeGraph(graph: AutomationGraph | undefined): AutomationGraph {
    if (!graph) {
        return emptyAutomationGraph;
    }

    return {
        nodes: graph.nodes.map((node) => ({
            id: node.id,
            moduleKey: node.moduleKey,
            kind: node.kind,
            position: {
                x: node.position.x,
                y: node.position.y,
            },
            config: node.config,
        })),
        edges: graph.edges.map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
        })),
    };
}

function getTriggerNode(
    graph: AutomationGraph,
): AutomationGraphNode | undefined {
    return graph.nodes.find((node) => node.kind === 'trigger');
}

function getTriggerEventTypeFromNode(node: AutomationGraphNode | undefined) {
    const eventType = node?.config.eventType;
    return typeof eventType === 'string' && eventType.trim().length > 0
        ? eventType.trim()
        : null;
}

function automationDefinitionValues(input: AutomationDefinitionInput) {
    const graph = normalizeGraph(input.graph);
    const trigger = getTriggerNode(graph);

    return {
        key: input.key,
        name: input.name,
        description: input.description ?? null,
        status: input.status ?? 'draft',
        maxConcurrentRuns:
            input.maxConcurrentRuns ?? defaultAutomationMaxConcurrentRuns,
        triggerModuleKey: trigger?.moduleKey ?? null,
        triggerEventType: getTriggerEventTypeFromNode(trigger),
        graph,
        metadata: input.metadata ?? {},
        createdByUserId: input.createdByUserId ?? null,
        updatedByUserId: input.updatedByUserId ?? null,
    };
}

function automationDefinitionUpdateValues(input: AutomationDefinitionUpdate) {
    const graph = input.graph ? normalizeGraph(input.graph) : undefined;
    const trigger = graph ? getTriggerNode(graph) : undefined;

    return {
        ...(input.key !== undefined ? { key: input.key } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
            ? { description: input.description }
            : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.maxConcurrentRuns !== undefined
            ? { maxConcurrentRuns: input.maxConcurrentRuns }
            : {}),
        ...(graph
            ? {
                  graph,
                  triggerModuleKey: trigger?.moduleKey ?? null,
                  triggerEventType: getTriggerEventTypeFromNode(trigger),
              }
            : {}),
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
        ...(input.updatedByUserId !== undefined
            ? { updatedByUserId: input.updatedByUserId }
            : {}),
        updatedAt: nextVersion(input.expectedUpdatedAt),
    };
}

export async function createAutomationDefinition(
    input: AutomationDefinitionInput,
): Promise<SelectAutomationDefinition> {
    const [created] = await storage()
        .insert(automationDefinitions)
        .values(automationDefinitionValues(input))
        .returning();

    if (!created) {
        throw new Error('Failed to create automation definition.');
    }

    await signalDueWork('automations');
    return created;
}

export async function upsertAutomationDefinitionByKey(
    input: AutomationDefinitionInput,
): Promise<SelectAutomationDefinition> {
    const values = automationDefinitionValues(input);
    const [definition] = await storage()
        .insert(automationDefinitions)
        .values(values)
        .onConflictDoUpdate({
            target: automationDefinitions.key,
            set: {
                name: values.name,
                description: values.description,
                ...(input.preserveExistingStatus
                    ? {}
                    : { status: values.status }),
                ...(input.maxConcurrentRuns !== undefined
                    ? { maxConcurrentRuns: values.maxConcurrentRuns }
                    : {}),
                triggerModuleKey: values.triggerModuleKey,
                triggerEventType: values.triggerEventType,
                graph: values.graph,
                metadata: values.metadata,
                updatedByUserId: values.updatedByUserId,
                updatedAt: new Date(),
            },
            setWhere: or(
                sql`${automationDefinitions.name} is distinct from ${values.name}`,
                sql`${automationDefinitions.description} is distinct from ${values.description}`,
                input.preserveExistingStatus
                    ? undefined
                    : sql`${automationDefinitions.status} is distinct from ${values.status}`,
                input.maxConcurrentRuns === undefined
                    ? undefined
                    : sql`${automationDefinitions.maxConcurrentRuns} is distinct from ${values.maxConcurrentRuns}`,
                sql`${automationDefinitions.triggerModuleKey} is distinct from ${values.triggerModuleKey}`,
                sql`${automationDefinitions.triggerEventType} is distinct from ${values.triggerEventType}`,
                sql`${automationDefinitions.graph} is distinct from ${JSON.stringify(values.graph)}::jsonb`,
                sql`${automationDefinitions.metadata} is distinct from ${JSON.stringify(values.metadata)}::jsonb`,
                sql`${automationDefinitions.updatedByUserId} is distinct from ${values.updatedByUserId}`,
            ),
        })
        .returning();

    if (!definition) {
        const existing = await getAutomationDefinitionByKey(input.key);
        if (!existing) {
            throw new Error('Failed to upsert automation definition.');
        }
        return existing;
    }

    await signalDueWork('automations');
    return definition;
}

// The revision describes source-managed content, not the current admin edits.
// Keeping it in metadata lets existing databases adopt synchronization without
// a migration and lets every worker check durable state instead of a local cache.
export async function syncManagedAutomationDefinitions(
    inputs: AutomationDefinitionInput[],
) {
    if (inputs.length === 0) {
        return { definitions: [], changedDefinitions: 0 };
    }

    const managed = inputs.map((input) => {
        const values = automationDefinitionValues(input);
        const managedRevision = createHash('sha256')
            .update(
                JSON.stringify({
                    values,
                    preserveExistingStatus:
                        input.preserveExistingStatus ?? false,
                }),
            )
            .digest('hex');
        return {
            input,
            values: {
                ...values,
                metadata: { ...values.metadata, managedRevision },
            },
            managedRevision,
        };
    });
    const keys = managed.map(({ values }) => values.key);
    const readReferences = () =>
        storage()
            .select({
                id: automationDefinitions.id,
                key: automationDefinitions.key,
                managedRevision: sql<
                    string | null
                >`${automationDefinitions.metadata}->>'managedRevision'`,
            })
            .from(automationDefinitions)
            .where(inArray(automationDefinitions.key, keys));
    const existing = await readReferences();
    const references = new Map(
        existing.map((definition) => [definition.key, definition]),
    );
    const changed = managed.filter(
        ({ values, managedRevision }) =>
            references.get(values.key)?.managedRevision !== managedRevision,
    );
    let changedDefinitions = 0;

    if (changed.length > 0) {
        await storage().transaction(async (tx) => {
            // Keep lock acquisition in the same order across concurrent workers.
            for (const { input, values, managedRevision } of changed.sort(
                (a, b) => a.values.key.localeCompare(b.values.key),
            )) {
                const [definition] = await tx
                    .insert(automationDefinitions)
                    .values(values)
                    .onConflictDoUpdate({
                        target: automationDefinitions.key,
                        set: {
                            name: values.name,
                            description: values.description,
                            ...(input.preserveExistingStatus
                                ? {}
                                : { status: values.status }),
                            ...(input.maxConcurrentRuns !== undefined
                                ? {
                                      maxConcurrentRuns:
                                          values.maxConcurrentRuns,
                                  }
                                : {}),
                            triggerModuleKey: values.triggerModuleKey,
                            triggerEventType: values.triggerEventType,
                            graph: values.graph,
                            metadata: values.metadata,
                            updatedByUserId: values.updatedByUserId,
                            updatedAt: new Date(),
                        },
                        // The conflict row is locked before this predicate is
                        // evaluated, so a competing worker cannot rewrite it.
                        setWhere: sql`${automationDefinitions.metadata}->>'managedRevision' is distinct from ${managedRevision}`,
                    })
                    .returning({
                        id: automationDefinitions.id,
                        key: automationDefinitions.key,
                    });
                if (definition) {
                    references.set(definition.key, {
                        ...definition,
                        managedRevision,
                    });
                    changedDefinitions += 1;
                }
            }
        });
        if (references.size < keys.length) {
            // Another worker may have installed a missing row after our read.
            for (const definition of await readReferences()) {
                references.set(definition.key, definition);
            }
        }
    }

    return {
        definitions: inputs.map(({ key }) => {
            const definition = references.get(key);
            if (!definition) {
                throw new Error(
                    'Managed automation definition was not initialized.',
                );
            }
            return { id: definition.id, key: definition.key };
        }),
        changedDefinitions,
    };
}

/**
 * Returns the definition as it is stored after this update, or `null` when a
 * newer version or a missing definition stopped it.
 */
export async function updateAutomationDefinition(
    id: number,
    input: AutomationDefinitionUpdate,
): Promise<SelectAutomationDefinition | null> {
    const values = automationDefinitionUpdateValues(input);
    const existing = await getAutomationDefinitionById(id);
    if (
        existing &&
        changesNothing(
            { ...values, updatedAt: undefined, updatedByUserId: undefined },
            existing,
        )
    ) {
        const { expectedStatus, expectedUpdatedAt, updatedByUserId } = input;
        // An older version is fine only for a save that was stored before its
        // answer got lost: same admin, same content and the status they see.
        return !expectedUpdatedAt ||
            expectedUpdatedAt.getTime() === existing.updatedAt.getTime() ||
            (expectedStatus === existing.status &&
                updatedByUserId === existing.updatedByUserId)
            ? existing
            : null;
    }

    const [updated] = await storage()
        .update(automationDefinitions)
        .set(values)
        .where(
            and(
                eq(automationDefinitions.id, id),
                matchesVersion(
                    automationDefinitions.updatedAt,
                    input.expectedUpdatedAt,
                ),
            ),
        )
        .returning();

    if (updated) await signalDueWork('automations');
    return updated ?? null;
}

export async function getAutomationDefinitionById(
    id: number,
): Promise<SelectAutomationDefinition | null> {
    const [definition] = await storage()
        .select()
        .from(automationDefinitions)
        .where(eq(automationDefinitions.id, id))
        .limit(1);

    return definition ?? null;
}

export async function getAutomationDefinitionByKey(
    key: string,
): Promise<SelectAutomationDefinition | null> {
    const [definition] = await storage()
        .select()
        .from(automationDefinitions)
        .where(eq(automationDefinitions.key, key))
        .limit(1);

    return definition ?? null;
}

export async function listAutomationDefinitions(filters?: {
    status?: AutomationDefinitionStatus | AutomationDefinitionStatus[];
    triggerEventType?: string;
    limit?: number;
    offset?: number;
    db?: DatabaseClient;
}): Promise<SelectAutomationDefinition[]> {
    const statuses = Array.isArray(filters?.status)
        ? filters.status
        : filters?.status
          ? [filters.status]
          : undefined;

    const db = filters?.db ?? storage();

    return db
        .select()
        .from(automationDefinitions)
        .where(
            and(
                statuses && statuses.length > 0
                    ? inArray(automationDefinitions.status, statuses)
                    : undefined,
                filters?.triggerEventType
                    ? eq(
                          automationDefinitions.triggerEventType,
                          filters.triggerEventType,
                      )
                    : undefined,
            ),
        )
        .orderBy(desc(automationDefinitions.updatedAt))
        .offset(filters?.offset ?? 0)
        .limit(filters?.limit ?? defaultRunLimit);
}

export function listEnabledAutomationDefinitionsForEventType(
    eventType: string,
    db: DatabaseClient = storage(),
): Promise<SelectAutomationDefinition[]> {
    return listAutomationDefinitions({
        status: 'enabled',
        triggerEventType: eventType,
        limit: 500,
        db,
    });
}

export function listEnabledAutomationDefinitionsForTriggerModule(
    triggerModuleKey: string,
): Promise<SelectAutomationDefinition[]> {
    return storage()
        .select()
        .from(automationDefinitions)
        .where(
            and(
                eq(automationDefinitions.status, 'enabled'),
                eq(automationDefinitions.triggerModuleKey, triggerModuleKey),
            ),
        )
        .orderBy(desc(automationDefinitions.updatedAt))
        .limit(500);
}

export async function createAutomationRun(
    input: CreateAutomationRunInput,
    db: DatabaseClient = storage(),
): Promise<SelectAutomationRun | null> {
    const definition = input.automationDefinition;
    const sourceEvent = input.sourceEvent ?? null;
    const sourceEventType = input.sourceEventType ?? sourceEvent?.type ?? null;
    const sourceAggregateId =
        input.sourceAggregateId ?? sourceEvent?.aggregateId ?? null;
    const values = {
        automationDefinitionId: definition.id,
        automationDefinitionKey: definition.key,
        automationDefinitionName: definition.name,
        source: input.source,
        sourceEventId: sourceEvent?.id ?? null,
        sourceEventType,
        sourceAggregateId,
        parentRunId: input.parentRunId ?? null,
        dryRun: input.dryRun ?? input.source === 'test',
        maxAttempts: input.maxAttempts ?? defaultRunMaxAttempts,
        nextRunAt: input.nextRunAt ?? new Date(),
        manualRequestedByUserId: input.manualRequestedByUserId ?? null,
        graphSnapshot: definition.graph,
        input: input.input ?? {},
    };

    if (input.source === 'schedule' && !sourceAggregateId) {
        throw new Error(
            'Scheduled automation runs require a sourceAggregateId.',
        );
    }

    if (input.source === 'schedule') {
        const [created] = await db
            .insert(automationRuns)
            .values(values)
            .onConflictDoNothing({
                target: [
                    automationRuns.automationDefinitionId,
                    automationRuns.sourceAggregateId,
                ],
                where: sql`${automationRuns.sourceEventType} in ('automation.schedule', 'automation.schedule.monthly')`,
            })
            .returning();

        if (created) await signalDueWork('automations', created.nextRunAt);
        return created ?? null;
    }

    const [created] = await db
        .insert(automationRuns)
        .values(values)
        .onConflictDoNothing({
            target: [
                automationRuns.automationDefinitionId,
                automationRuns.sourceEventId,
            ],
            where: sql`${automationRuns.source} = 'event'`,
        })
        .returning();

    if (created) await signalDueWork('automations', created.nextRunAt);
    return created ?? null;
}

export async function startAutomationRun(
    id: number,
    {
        now = new Date(),
        lockedBy = 'automation-runner',
    }: {
        now?: Date;
        lockedBy?: string;
    } = {},
): Promise<SelectAutomationRun | null> {
    const [updated] = await storage()
        .update(automationRuns)
        .set({
            status: 'running',
            attempt: sql`${automationRuns.attempt} + 1`,
            lockedAt: now,
            lockedBy,
            startedAt: now,
            updatedAt: now,
        })
        .where(
            and(
                eq(automationRuns.id, id),
                inArray(automationRuns.status, ['queued', 'retrying']),
            ),
        )
        .returning();

    return updated ?? null;
}

type AutomationRunListFilters = {
    automationDefinitionId?: number;
    status?: AutomationRunStatus | AutomationRunStatus[];
    sourceEventId?: number;
    failedOnly?: boolean;
    limit?: number;
};

async function readAutomationRuns(
    filters?: AutomationRunListFilters,
    boundary?: { createdAt: string; id: number },
) {
    const statuses = filters?.failedOnly
        ? ['failed' as const]
        : Array.isArray(filters?.status)
          ? filters.status
          : filters?.status
            ? [filters.status]
            : undefined;

    return storage()

        .select({
            ...getTableColumns(automationRuns),
            cursorTimestamp: sql<string>`to_char(${automationRuns.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        })
        .from(automationRuns)
        .where(
            and(
                boundary
                    ? sql`(${automationRuns.createdAt}, ${automationRuns.id}) < (${boundary.createdAt}::timestamp, ${boundary.id})`
                    : undefined,
                filters?.automationDefinitionId
                    ? eq(
                          automationRuns.automationDefinitionId,
                          filters.automationDefinitionId,
                      )
                    : undefined,
                statuses && statuses.length > 0
                    ? inArray(automationRuns.status, statuses)
                    : undefined,
                filters?.sourceEventId
                    ? eq(automationRuns.sourceEventId, filters.sourceEventId)
                    : undefined,
            ),
        )
        .orderBy(desc(automationRuns.createdAt), desc(automationRuns.id))
        .limit(filters?.limit ?? defaultRunLimit);
}

export async function listAutomationRuns(
    filters?: AutomationRunListFilters,
): Promise<SelectAutomationRun[]> {
    const rows = await readAutomationRuns(filters);
    return rows.map(({ cursorTimestamp, ...row }) => row);
}

export async function getAutomationRunsPage({
    cursor,
    limit = defaultRunLimit,
    ...filters
}: AutomationRunListFilters & { cursor?: string }) {
    const scope = JSON.stringify([
        'automation-runs',
        filters.automationDefinitionId ?? null,
        filters.sourceEventId ?? null,
        filters.failedOnly
            ? ['failed']
            : [filters.status ?? []].flat().toSorted(),
    ]);
    const codec = cursorCodec(
        scope,
        z.object({
            createdAt: z.iso.datetime(),
            id: z.number().int().positive(),
        }),
    );
    const rows = await readAutomationRuns(
        { ...filters, limit: limit + 1 },
        cursor ? codec.decode(cursor) : undefined,
    );
    const page = cursorPage(rows, limit, (row) =>
        codec.encode({ createdAt: row.cursorTimestamp, id: row.id }),
    );
    return {
        items: page.items.map(({ cursorTimestamp, ...row }) => row),
        nextCursor: page.nextCursor,
    };
}

export type AutomationDefinitionRunSummary = {
    automationDefinitionId: number;
    latestRun: SelectAutomationRun | null;
    failedRunsCount: number;
};

export async function listAutomationDefinitionRunSummaries(
    automationDefinitionIds: number[],
): Promise<AutomationDefinitionRunSummary[]> {
    const definitionIds = [...new Set(automationDefinitionIds)].filter((id) =>
        Number.isInteger(id),
    );

    if (definitionIds.length === 0) {
        return [];
    }

    const [latestRuns, failedCountRows] = await Promise.all([
        storage()
            .selectDistinctOn([automationRuns.automationDefinitionId])
            .from(automationRuns)
            .where(
                inArray(automationRuns.automationDefinitionId, definitionIds),
            )
            .orderBy(
                automationRuns.automationDefinitionId,
                desc(automationRuns.createdAt),
                desc(automationRuns.id),
            ),
        storage()
            .select({
                automationDefinitionId: automationRuns.automationDefinitionId,
                failedRunsCount: sql<number>`count(*)::int`,
            })
            .from(automationRuns)
            .where(
                and(
                    inArray(
                        automationRuns.automationDefinitionId,
                        definitionIds,
                    ),
                    eq(automationRuns.status, 'failed'),
                ),
            )
            .groupBy(automationRuns.automationDefinitionId),
    ]);
    const latestRunsByDefinitionId = new Map(
        latestRuns.map((run) => [run.automationDefinitionId, run]),
    );
    const failedRunsByDefinitionId = new Map(
        failedCountRows.map((row) => [
            row.automationDefinitionId,
            Number(row.failedRunsCount),
        ]),
    );

    return definitionIds.map((automationDefinitionId) => ({
        automationDefinitionId,
        latestRun: latestRunsByDefinitionId.get(automationDefinitionId) ?? null,
        failedRunsCount:
            failedRunsByDefinitionId.get(automationDefinitionId) ?? 0,
    }));
}

export async function getAutomationRunById(
    id: number,
): Promise<SelectAutomationRun | null> {
    const [run] = await storage()
        .select()
        .from(automationRuns)
        .where(eq(automationRuns.id, id))
        .limit(1);

    return run ?? null;
}

export async function claimDueAutomationRuns({
    limit = 20,
    now = new Date(),
    lockedBy = 'automation-runner',
    db = storage(),
}: {
    limit?: number;
    now?: Date;
    lockedBy?: string;
    db?: DatabaseClient;
} = {}): Promise<SelectAutomationRun[]> {
    if (limit <= 0) {
        return [];
    }

    const runningAutomationRuns = alias(
        automationRuns,
        'running_automation_runs',
    );
    const candidatePageSize = Math.max(limit * 4, 50);

    return db.transaction(async (tx) => {
        const claimed: SelectAutomationRun[] = [];
        const remainingCapacityByDefinitionId = new Map<number, number>();
        let cursor: { id: number; nextRunAt: Date } | null = null;

        while (claimed.length < limit) {
            const candidates = await tx
                .select({
                    id: automationRuns.id,
                    automationDefinitionId:
                        automationRuns.automationDefinitionId,
                    nextRunAt: automationRuns.nextRunAt,
                })
                .from(automationRuns)
                .where(
                    and(
                        inArray(automationRuns.status, ['queued', 'retrying']),
                        lte(automationRuns.nextRunAt, now),
                        cursor
                            ? or(
                                  gt(
                                      automationRuns.nextRunAt,
                                      cursor.nextRunAt,
                                  ),
                                  and(
                                      eq(
                                          automationRuns.nextRunAt,
                                          cursor.nextRunAt,
                                      ),
                                      gt(automationRuns.id, cursor.id),
                                  ),
                              )
                            : undefined,
                    ),
                )
                .orderBy(asc(automationRuns.nextRunAt), asc(automationRuns.id))
                .limit(candidatePageSize);

            if (candidates.length === 0) {
                break;
            }

            for (const candidate of candidates) {
                cursor = {
                    id: candidate.id,
                    nextRunAt: candidate.nextRunAt,
                };

                if (claimed.length >= limit) {
                    break;
                }

                let remainingCapacity = remainingCapacityByDefinitionId.get(
                    candidate.automationDefinitionId,
                );

                if (remainingCapacity === undefined) {
                    await tx.execute(
                        sql`select pg_advisory_xact_lock(${automationDefinitionAdvisoryLockNamespace}, ${candidate.automationDefinitionId});`,
                    );

                    const [capacity] = await tx
                        .select({
                            maxConcurrentRuns:
                                automationDefinitions.maxConcurrentRuns,
                            runningCount: sql<number>`count(${runningAutomationRuns.id})::int`,
                        })
                        .from(automationDefinitions)
                        .leftJoin(
                            runningAutomationRuns,
                            and(
                                eq(
                                    runningAutomationRuns.automationDefinitionId,
                                    automationDefinitions.id,
                                ),
                                eq(runningAutomationRuns.status, 'running'),
                            ),
                        )
                        .where(
                            eq(
                                automationDefinitions.id,
                                candidate.automationDefinitionId,
                            ),
                        )
                        .groupBy(
                            automationDefinitions.id,
                            automationDefinitions.maxConcurrentRuns,
                        )
                        .limit(1);

                    remainingCapacity = capacity
                        ? Math.max(
                              0,
                              capacity.maxConcurrentRuns -
                                  Number(capacity.runningCount),
                          )
                        : 0;
                    remainingCapacityByDefinitionId.set(
                        candidate.automationDefinitionId,
                        remainingCapacity,
                    );
                }

                if (remainingCapacity <= 0) {
                    continue;
                }

                const [updated] = await tx
                    .update(automationRuns)
                    .set({
                        status: 'running',
                        attempt: sql`${automationRuns.attempt} + 1`,
                        lockedAt: now,
                        lockedBy,
                        startedAt: now,
                        updatedAt: now,
                    })
                    .where(
                        and(
                            eq(automationRuns.id, candidate.id),
                            inArray(automationRuns.status, [
                                'queued',
                                'retrying',
                            ]),
                            lte(automationRuns.nextRunAt, now),
                        ),
                    )
                    .returning();

                if (updated) {
                    claimed.push(updated);
                    remainingCapacityByDefinitionId.set(
                        candidate.automationDefinitionId,
                        remainingCapacity - 1,
                    );
                }
            }

            if (candidates.length < candidatePageSize) {
                break;
            }
        }

        return claimed;
    });
}

export async function recoverStaleAutomationRuns({
    staleBefore,
    now = new Date(),
    db = storage(),
}: {
    staleBefore: Date;
    now?: Date;
    db?: DatabaseClient;
}) {
    const recovered = await db
        .update(automationRuns)
        .set({
            status: 'retrying',
            lockedAt: null,
            lockedBy: null,
            nextRunAt: now,
            updatedAt: now,
        })
        .where(
            and(
                eq(automationRuns.status, 'running'),
                lte(automationRuns.lockedAt, staleBefore),
                gt(automationRuns.maxAttempts, automationRuns.attempt),
            ),
        )
        .returning({ id: automationRuns.id });

    const failed = await db
        .update(automationRuns)
        .set({
            status: 'failed',
            lockedAt: null,
            lockedBy: null,
            completedAt: now,
            errorCode: 'stale_run_attempts_exhausted',
            errorMessage: 'Automation run exceeded the stale lock retry limit.',
            updatedAt: now,
        })
        .where(
            and(
                eq(automationRuns.status, 'running'),
                lte(automationRuns.lockedAt, staleBefore),
                lte(automationRuns.maxAttempts, automationRuns.attempt),
            ),
        )
        .returning({ id: automationRuns.id });

    return {
        recovered: recovered.length,
        failed: failed.length,
    };
}

export async function completeAutomationRun(
    input: CompleteAutomationRunInput,
): Promise<SelectAutomationRun | null> {
    const now = new Date();
    const retry =
        input.status === 'failed' && input.retryAt
            ? {
                  status: 'retrying' as const,
                  completedAt: null,
                  nextRunAt: input.retryAt,
              }
            : {
                  status: input.status,
                  completedAt: now,
                  nextRunAt: now,
              };

    const [updated] = await storage()
        .update(automationRuns)
        .set({
            ...retry,
            output: input.output ?? {},
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage ?? null,
            lockedAt: null,
            lockedBy: null,
            updatedAt: now,
        })
        .where(eq(automationRuns.id, input.id))
        .returning();

    if (updated?.status === 'retrying')
        await signalDueWork('automations', updated.nextRunAt);
    return updated ?? null;
}

export async function retryFailedAutomationRun(
    input: RetryFailedAutomationRunInput,
): Promise<SelectAutomationRun | null> {
    const now = new Date();
    const [updated] = await storage()
        .update(automationRuns)
        .set({
            source: 'manual',
            status: 'retrying',
            dryRun: false,
            maxAttempts: sql<number>`${automationRuns.maxAttempts} + 1`,
            nextRunAt: input.retryAt ?? now,
            lockedAt: null,
            lockedBy: null,
            completedAt: null,
            manualRequestedByUserId: input.manualRequestedByUserId ?? null,
            updatedAt: now,
        })
        .where(
            and(
                eq(automationRuns.id, input.id),
                eq(automationRuns.status, 'failed'),
            ),
        )
        .returning();

    if (updated) await signalDueWork('automations', updated.nextRunAt);
    return updated ?? null;
}

export async function recordAutomationRunStep(
    input: RecordAutomationRunStepInput,
): Promise<SelectAutomationRunStep> {
    const now = new Date();
    const [step] = await storage()
        .insert(automationRunSteps)
        .values({
            runId: input.runId,
            nodeId: input.nodeId,
            moduleKey: input.moduleKey,
            moduleKind: input.moduleKind,
            status: input.status,
            input: input.input ?? {},
            output: input.output ?? {},
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage ?? null,
            startedAt: input.startedAt ?? now,
            completedAt: input.completedAt ?? null,
        })
        .onConflictDoUpdate({
            target: [automationRunSteps.runId, automationRunSteps.nodeId],
            set: {
                status: input.status,
                input: input.input ?? {},
                output: input.output ?? {},
                errorCode: input.errorCode ?? null,
                errorMessage: input.errorMessage ?? null,
                startedAt: input.startedAt ?? now,
                completedAt: input.completedAt ?? null,
                updatedAt: now,
            },
        })
        .returning();

    if (!step) {
        throw new Error('Failed to record automation run step.');
    }

    return step;
}

export async function listAutomationRunSteps(
    runId: number,
): Promise<SelectAutomationRunStep[]> {
    return storage()
        .select()
        .from(automationRunSteps)
        .where(eq(automationRunSteps.runId, runId))
        .orderBy(asc(automationRunSteps.createdAt), asc(automationRunSteps.id));
}

export async function getAutomationEventCursor(
    key = defaultCursorKey,
): Promise<number> {
    const [cursor] = await storage()
        .select()
        .from(automationEventCursors)
        .where(eq(automationEventCursors.key, key))
        .limit(1);

    return cursor?.lastEventId ?? 0;
}

export async function initializeAutomationEventCursorToLatest({
    key = defaultCursorKey,
    db = storage(),
}: {
    key?: string;
    db?: DatabaseClient;
} = {}): Promise<number> {
    const [existingCursor] = await db
        .select({ lastEventId: automationEventCursors.lastEventId })
        .from(automationEventCursors)
        .where(eq(automationEventCursors.key, key))
        .limit(1);
    if (existingCursor) {
        return existingCursor.lastEventId;
    }

    const [latestEvent] = await db
        .select({
            lastEventId: sql<number>`coalesce(max(${events.id}), 0)`,
        })
        .from(events);
    const lastEventId = Number(latestEvent?.lastEventId ?? 0);

    await db
        .insert(automationEventCursors)
        .values({
            key,
            lastEventId,
        })
        .onConflictDoNothing({
            target: automationEventCursors.key,
        });

    return lastEventId;
}

export async function advanceAutomationEventCursor({
    lastEventId,
    key = defaultCursorKey,
    db = storage(),
}: {
    lastEventId: number;
    key?: string;
    db?: DatabaseClient;
}) {
    await db
        .insert(automationEventCursors)
        .values({
            key,
            lastEventId,
        })
        .onConflictDoUpdate({
            target: automationEventCursors.key,
            set: {
                lastEventId,
                updatedAt: new Date(),
            },
        });
}

export function listDomainEventsAfterId({
    afterEventId,
    eventTypes,
    limit = 500,
    db = storage(),
}: {
    afterEventId: number;
    eventTypes?: string[];
    limit?: number;
    db?: DatabaseClient;
}): Promise<DomainEventRow[]> {
    return db
        .select()
        .from(events)
        .where(
            and(
                gt(events.id, afterEventId),
                eventTypes && eventTypes.length > 0
                    ? inArray(events.type, eventTypes)
                    : undefined,
            ),
        )
        .orderBy(asc(events.id))
        .limit(limit);
}

export function listRecentDomainEvents({
    eventTypes,
    limit = 25,
    db = storage(),
}: {
    eventTypes?: string[];
    limit?: number;
    db?: DatabaseClient;
} = {}): Promise<DomainEventRow[]> {
    return db
        .select()
        .from(events)
        .where(
            eventTypes && eventTypes.length > 0
                ? inArray(events.type, eventTypes)
                : undefined,
        )
        .orderBy(desc(events.id))
        .limit(limit);
}

export async function getDomainEventById(
    eventId: number,
): Promise<DomainEventRow | null> {
    const [event] = await storage()
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .limit(1);

    return event ?? null;
}

export async function getRunnableAutomationEventTypes() {
    const rows = await storage()
        .selectDistinct({ eventType: automationDefinitions.triggerEventType })
        .from(automationDefinitions)
        .where(
            and(
                eq(automationDefinitions.status, 'enabled'),
                sql`${automationDefinitions.triggerEventType} is not null`,
            ),
        );

    return rows
        .map((row) => row.eventType)
        .filter((eventType): eventType is string => Boolean(eventType));
}

export async function enqueueAutomationRunsForEvent(
    event: DomainEventRow,
    options: {
        db?: DatabaseClient;
    } = {},
): Promise<SelectAutomationRun[]> {
    return enqueueAutomationRunsForEvents([event], options);
}

/**
 * Enqueue the enabled event automations for several events, reading the
 * definitions once per event type. Runs are created in event order, then
 * definition order, as calling `enqueueAutomationRunsForEvent` for each
 * event would; with no enabled definition no run statement is issued.
 */
export async function enqueueAutomationRunsForEvents(
    domainEvents: readonly DomainEventRow[],
    {
        db = storage(),
    }: {
        db?: DatabaseClient;
    } = {},
): Promise<SelectAutomationRun[]> {
    const definitionsByEventType = new Map<
        string,
        SelectAutomationDefinition[]
    >();
    const createdRuns: SelectAutomationRun[] = [];

    for (const event of domainEvents) {
        let definitions = definitionsByEventType.get(event.type);
        if (!definitions) {
            definitions = await listEnabledAutomationDefinitionsForEventType(
                event.type,
                db,
            );
            definitionsByEventType.set(event.type, definitions);
        }

        for (const definition of definitions) {
            const run = await createAutomationRun(
                {
                    automationDefinition: definition,
                    source: 'event',
                    sourceEvent: event,
                    input: {
                        eventId: event.id,
                        eventType: event.type,
                        aggregateId: event.aggregateId,
                        data:
                            event.data && typeof event.data === 'object'
                                ? (event.data as AutomationJsonObject)
                                : {},
                    },
                },
                db,
            );

            if (run) {
                createdRuns.push(run);
            }
        }
    }

    return createdRuns;
}

export async function getAutomationRunWithSteps(id: number) {
    const [run, steps] = await Promise.all([
        getAutomationRunById(id),
        listAutomationRunSteps(id),
    ]);

    if (!run) {
        return null;
    }

    return {
        ...run,
        steps,
    };
}
