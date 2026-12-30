import 'server-only';

import {
    type EntityStandardized,
    getAccountGardensMetadata,
    getAccountUsers,
    getEntitiesFormatted,
    getFarms,
    getOperations,
    type getRaisedBed,
} from '@gredice/storage';
import { cache } from 'react';

export type RaisedBedDetail = NonNullable<
    Awaited<ReturnType<typeof getRaisedBed>>
>;

// Add-ons follow the bed even if an operation lacks a garden ID. The diary
// and operations card only include operations from the current garden.
export const getAccountBedOperations = cache(
    (accountId: string, raisedBedId: number) =>
        getOperations(accountId, undefined, raisedBedId),
);

export const getGardenBedOperations = cache(
    async (accountId: string, gardenId: number, raisedBedId: number) => {
        const operations = await getAccountBedOperations(
            accountId,
            raisedBedId,
        );
        return operations.filter(
            (operation) => operation.gardenId === gardenId,
        );
    },
);

export const getBedOperationDefinitions = cache(() =>
    getEntitiesFormatted<EntityStandardized>('operation'),
);

export const getBedGarden = cache(
    async (accountId: string, gardenId: number) => {
        const gardens = await getAccountGardensMetadata(accountId);
        return gardens.find((garden) => garden.id === gardenId);
    },
);

export async function getBedGardenName(accountId: string, gardenId: number) {
    return (await getBedGarden(accountId, gardenId))?.name ?? null;
}

export async function getBedOperationRows(
    accountId: string,
    gardenId: number,
    bed: RaisedBedDetail,
    limit?: number,
) {
    const [bedOperations, definitions, members, gardenName] = await Promise.all(
        [
            getGardenBedOperations(accountId, gardenId, bed.id),
            getBedOperationDefinitions(),
            getAccountUsers(accountId),
            getBedGardenName(accountId, gardenId),
        ],
    );
    // The gallery shares these newest-first reads. Pass one extra row to
    // the client so it can offer older history without hydrating every task.
    const operations =
        limit === undefined ? bedOperations : bedOperations.slice(0, limit + 1);
    const farms = operations.some((op) => op.farmId) ? await getFarms() : [];
    const labels = new Map(
        definitions.map((op) => [op.id, op.information?.label]),
    );
    const positions = new Map(
        bed.fields.map((field) => [field.id, field.positionIndex + 1]),
    );

    return {
        accountUserNames: members
            .map((member) => member.user.userName)
            .join(', '),
        gardenName: gardenName ?? 'N/A',
        raisedBedName: bed.name,
        physicalId: bed.physicalId,
        operations: operations.map((op) => ({
            id: op.id,
            label: labels.get(op.entityId) || 'N/A',
            entityId: op.entityId,
            taskVersionEventId: op.taskVersionEventId,
            status: op.status,
            timestamp: op.timestamp,
            createdAt: op.createdAt,
            scheduledDate: op.scheduledDate,
            completedAt: op.completedAt,
            farmName: op.farmId
                ? (farms.find((farm) => farm.id === op.farmId)?.name ?? 'N/A')
                : null,
            position: op.raisedBedFieldId
                ? positions.get(op.raisedBedFieldId)
                : undefined,
        })),
    };
}
