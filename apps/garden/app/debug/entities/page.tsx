import { DebugScenePage } from '../DebugScenePage';
import {
    resolveGameProfileDate,
    serializeGameProfileDate,
} from '../profile/game/profileDate';
import { SandboxDebugActions } from '../sandbox/SandboxDebugActions';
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
        <DebugScenePage
            title="Svi blokovi"
            actions={
                <SandboxDebugActions storageKey={entityGridSandboxStorageKey} />
            }
        >
            <EntityGridViewerDynamic
                freezeTime={serializeGameProfileDate(freezeTime)}
                storageKey={entityGridSandboxStorageKey}
            />
        </DebugScenePage>
    );
}
