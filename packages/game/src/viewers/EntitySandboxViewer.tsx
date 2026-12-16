'use client';

import { type HTMLAttributes, useMemo } from 'react';
import { GameSceneDynamic } from '../GameSceneDynamic';
import { localSandboxBlockNames } from '../localSandboxBlockData';
import { EntityGridStreamContext } from '../scene/resources/EntityGridStreamContext';
import { EntityGridStream } from './entityGridStream';
import { createEntitySandboxStacks } from './entitySandboxLayout';

const defaultColumns = 9;
// Leave room for the wider aisles while keeping small tools recognizable.
const gridCameraZoom = 50;

export const entitySandboxStorageKey = 'gredice.debug.entities.sandbox.v1';

export function getEntitySandboxStorageKey(entityName: string) {
    return `gredice.debug.entity.${encodeURIComponent(entityName)}.sandbox.v1`;
}

export type EntitySandboxViewerProps = HTMLAttributes<HTMLDivElement> & {
    columns?: number;
    debugHud?: boolean;
    freezeTime?: Date;
    entityName?: string;
    localSandboxStorageKey?: string;
    rotation?: number;
    variant?: number;
};

export function EntitySandboxViewer({
    className,
    columns = defaultColumns,
    debugHud,
    entityName,
    localSandboxStorageKey,
    rotation,
    variant,
    ...rest
}: EntitySandboxViewerProps) {
    const normalizedRotation =
        rotation === undefined ? undefined : ((rotation % 4) + 4) % 4;
    const blockNames = useMemo(
        () => (entityName ? [entityName] : [...localSandboxBlockNames]),
        [entityName],
    );
    const stacks = useMemo(
        () =>
            createEntitySandboxStacks({
                blockNames,
                columns,
                rotation: normalizedRotation,
                variant,
            }),
        [blockNames, columns, normalizedRotation, variant],
    );
    const stream = useMemo(
        () => (entityName ? null : new EntityGridStream(stacks)),
        [entityName, stacks],
    );
    const storageKey =
        localSandboxStorageKey ??
        (entityName
            ? getEntitySandboxStorageKey(entityName)
            : entitySandboxStorageKey);

    return (
        <EntityGridStreamContext.Provider value={stream}>
            <GameSceneDynamic
                cameraZoom={entityName ? undefined : gridCameraZoom}
                className={className}
                dayNightCycleDisabled={false}
                deferDetails={false}
                flags={{
                    enableDebugHudFlag: debugHud,
                }}
                key={storageKey}
                localSandboxInitialStacks={stacks}
                localSandboxStorageKey={storageKey}
                noSound
                zoom={entityName ? 'normal' : 'far'}
                {...rest}
            />
        </EntityGridStreamContext.Provider>
    );
}
