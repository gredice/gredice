'use server';

import { getEntitiesFormatted, getEntitiesRaw } from '@gredice/storage';
import { cache } from 'react';
import type { EntityStandardized } from '../../../../lib/@types/EntityStandardized';
import { auth } from '../../../../lib/auth/auth';
import { entityDisplayName } from '../../../../src/entities/entityAttributes';

export async function getEntities(entityTypeName: string) {
    await auth(['admin']);
    return getEntitiesFormatted<EntityStandardized>(entityTypeName);
}

export const getRefEntities = cache(async (entityTypeName: string) => {
    await auth(['admin']);
    const entities = await getEntitiesRaw(entityTypeName);
    return entities.map((entity) => ({
        id: entity.id,
        label: entityDisplayName(entity),
        state: entity.state,
    }));
});
