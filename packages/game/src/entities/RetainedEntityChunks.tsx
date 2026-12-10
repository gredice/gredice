import { useMemo } from 'react';
import { EntityInteractionActionsProvider } from '../controls/EntityInteractionActions';
import type { RetainedGardenScene } from '../scene/compiler/retainedGardenScene';
import { isEnvironmentAnimalEntityName } from './ladybugs/environmentAnimalPolicy';
import {
    isInstancedEntity,
    RetainedEntityChunk,
    type RetainedEntityChunkProps,
} from './RetainedEntityChunk';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';

export function RetainedEntityChunks({
    scene,
    shareInteractionActions = false,
    ...props
}: Omit<RetainedEntityChunkProps, 'chunk'> & {
    scene: RetainedGardenScene;
    shareInteractionActions?: boolean;
}) {
    const hasRetainedControls = useMemo(
        () =>
            shareInteractionActions &&
            scene.chunks.some((chunk) => {
                for (const name of chunk.assetUsage.keys()) {
                    if (
                        !isInstancedEntity(name) &&
                        !isEnvironmentAnimalEntityName(name)
                    ) {
                        return true;
                    }
                }
                return false;
            }),
        [scene.chunks, shareInteractionActions],
    );
    const content = (
        <RetainedEntitySceneContext value={scene.stacks}>
            {scene.chunks.map((chunk) => (
                <RetainedEntityChunk key={chunk.key} chunk={chunk} {...props} />
            ))}
        </RetainedEntitySceneContext>
    );
    return hasRetainedControls ? (
        <EntityInteractionActionsProvider>
            {content}
        </EntityInteractionActionsProvider>
    ) : (
        content
    );
}
