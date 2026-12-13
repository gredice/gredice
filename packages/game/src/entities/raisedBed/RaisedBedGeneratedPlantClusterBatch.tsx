'use client';

import { useEffect, useMemo } from 'react';
import type { PlantLodLevel } from '../../generators/plant/lib/plantLod';
import type { PlantSpriteAtlas } from '../../generators/plant/lib/plantSpriteAtlas';
import { usePlantCards } from '../../generators/plant/parts/PlantSpriteBatch';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import {
    getGeneratedPlantProfileSessionId,
    recordGeneratedPlantProfileBatch,
    removeGeneratedPlantProfileBatch,
} from '../../scene/generatedPlantProfileMetrics';
import { registerGeneratedPlantRenderBatch } from '../../scene/generatedPlantRenderRegistry';
import {
    type GeneratedPlantCardField,
    getGeneratedPlantFieldCards,
} from './generatedPlantFieldCards';

export function RaisedBedGeneratedPlantClusterBatch({
    atlas,
    batchKey,
    fields,
    lodLevel,
}: {
    atlas: PlantSpriteAtlas;
    batchKey: string;
    fields: GeneratedPlantCardField[];
    lodLevel: Exclude<PlantLodLevel, 'near'>;
}) {
    const sources = useMemo(
        () => fields.flatMap(getGeneratedPlantFieldCards),
        [fields],
    );
    const cardBatch = usePlantCards({
        atlas,
        sources,
        level: lodLevel,
        debugName: `RaisedBedPlantClusters:${batchKey}`,
    });
    useEffect(() => {
        if (lodLevel !== 'mid') return;
        updateGameProfileMetadata({
            generatedPlantSpriteInstanceCount: cardBatch.spriteCount,
            generatedPlantSpriteAtlas: atlas.getStats(),
        });
        return () =>
            updateGameProfileMetadata({
                generatedPlantSpriteInstanceCount: 0,
                generatedPlantSpriteAtlas: undefined,
            });
    }, [atlas, lodLevel, cardBatch]);
    const clusterPrimitiveTriangleCount = cardBatch.triangles;
    useEffect(
        () =>
            registerGeneratedPlantRenderBatch(batchKey, {
                clusterInstanceCount: sources.length,
                clusterPrimitiveTriangleCount,
                detailedInstanceCount: 0,
                detailedLeafTriangleCount: 0,
                nearInstanceCount: 0,
                pendingDetailInstanceCount: 0,
            }),
        [batchKey, sources.length, clusterPrimitiveTriangleCount],
    );

    useEffect(() => {
        const sessionId = getGeneratedPlantProfileSessionId();
        if (sessionId === null || fields.length === 0) {
            return;
        }

        recordGeneratedPlantProfileBatch(
            batchKey,
            {
                activeArchetypeCount: 0,
                failedArchetypeCount: 0,
                fields: fields.map((field) => ({
                    billboardInstanceCount: field.instances.length,
                    fieldKey: field.fieldKey,
                    instanceCount: field.instances.length,
                    raisedBedId: field.instances[0]?.raisedBedId ?? 0,
                    resolvedInstanceCount: 0,
                })),
                status: 'billboard',
            },
            sessionId,
        );

        return () => removeGeneratedPlantProfileBatch(batchKey, sessionId);
    }, [batchKey, fields]);

    return cardBatch.cards;
}
