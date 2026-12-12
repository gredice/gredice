import { Button } from '@gredice/ui/Button';
import { LayoutGrid } from '@gredice/ui/icons';
import { DebugScenePage } from '../../DebugScenePage';
import {
    resolveGameProfileDate,
    serializeGameProfileDate,
} from '../../profile/game/profileDate';
import { SandboxDebugActions } from '../../sandbox/SandboxDebugActions';
import { getEntitySandboxStorageKey } from '../entitySandboxStorage';
import { EntityViewerDynamic } from './EntityViewerDynamic';

export const instant = false;

type EntityDebugParams = Promise<{ entityName: string }>;
type EntityDebugSearchParams = Promise<
    Record<string, string | string[] | undefined>
>;

function firstValue(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

function resolveNumber(value: string | undefined) {
    if (!value) return undefined;

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

export default async function DebugEntityPage({
    params,
    searchParams,
}: {
    params: EntityDebugParams;
    searchParams: EntityDebugSearchParams;
}) {
    const [{ entityName }, query] = await Promise.all([params, searchParams]);
    const rotation = resolveNumber(firstValue(query.rotation));
    const variant = resolveNumber(firstValue(query.variant));
    const storageKey = getEntitySandboxStorageKey(entityName);

    return (
        <DebugScenePage
            title={entityName}
            actions={
                <>
                    <Button
                        className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
                        href="/debug/entities"
                        variant="outlined"
                        title="Svi blokovi"
                        startDecorator={<LayoutGrid className="size-4" />}
                    >
                        <span className="max-sm:sr-only">Svi blokovi</span>
                    </Button>
                    <SandboxDebugActions storageKey={storageKey} />
                </>
            }
        >
            <EntityViewerDynamic
                entityName={entityName}
                freezeTime={serializeGameProfileDate(
                    resolveGameProfileDate(firstValue(query.date)),
                )}
                rotation={rotation}
                storageKey={storageKey}
                variant={variant}
            />
        </DebugScenePage>
    );
}
