import {
    resolveGameProfileDate,
    serializeGameProfileDate,
} from '../profile/game/profileDate';
import { EntityDebugScenePage } from './EntityDebugScenePage';
import { EntityGridViewerDynamic } from './EntityGridViewerDynamic';
import { entityGridSandboxStorageKey } from './entitySandboxStorage';

export const instant = false;

export default async function DebugEntitiesPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const query = await searchParams;
    const freezeTime = resolveGameProfileDate(
        Array.isArray(query.date) ? query.date[0] : query.date,
    );
    return (
        <EntityDebugScenePage storageKey={entityGridSandboxStorageKey}>
            <EntityGridViewerDynamic
                freezeTime={serializeGameProfileDate(freezeTime)}
                storageKey={entityGridSandboxStorageKey}
            />
        </EntityDebugScenePage>
    );
}
