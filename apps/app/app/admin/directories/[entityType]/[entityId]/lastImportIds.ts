import type { SelectEntityRevision } from '@gredice/storage';

/**
 * The last import that changed each attribute, by the id of its definition.
 * An import is stored in one transaction, so its changes have the same time.
 */
export function lastImportIds(
    revisions: Pick<
        SelectEntityRevision,
        'action' | 'attributeDefinitionId' | 'createdAt' | 'id'
    >[],
) {
    const importIds = new Map(
        revisions
            .filter(({ action }) => action === 'entity.imported')
            .map(({ createdAt, id }) => [createdAt.getTime(), id]),
    );
    const lastIds = new Map<number, number>();
    for (const { attributeDefinitionId, createdAt } of revisions) {
        const importId = importIds.get(createdAt.getTime());
        if (attributeDefinitionId !== null && importId !== undefined) {
            lastIds.set(
                attributeDefinitionId,
                Math.max(importId, lastIds.get(attributeDefinitionId) ?? 0),
            );
        }
    }
    return lastIds;
}
