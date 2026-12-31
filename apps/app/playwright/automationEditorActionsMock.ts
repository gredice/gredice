import type {
    AutomationSaveResult,
    SaveAutomationDefinitionPayload,
} from '../app/admin/automations/actions';
import { holdsValues, saveRecord } from './recordServerMock';

/** The automation as the server has it when the editor opens. */
export const loadedAutomation = {
    id: 8,
    key: 'mjesecna-biljeska',
    name: 'Mjesečna bilješka',
    description: '',
    maxConcurrentRuns: 1,
    status: 'enabled' as const,
    graph: {
        nodes: [
            {
                id: 'okidac',
                moduleKey: 'trigger.scheduleMonthly',
                kind: 'trigger' as const,
                position: { x: 0, y: 0 },
                config: {},
            },
            {
                id: 'zapis',
                moduleKey: 'action.log',
                kind: 'action' as const,
                position: { x: 320, y: 0 },
                config: {},
            },
        ],
        edges: [{ id: 'okidac-zapis', source: 'okidac', target: 'zapis' }],
    },
};

async function save(
    ...record: Parameters<typeof saveRecord>
): Promise<AutomationSaveResult> {
    const saved = await saveRecord(...record);
    if ('hasConflict' in saved) {
        return { ok: false, errors: ['Sukob.'], conflict: true };
    }
    return 'error' in saved
        ? { ok: false, errors: [saved.error] }
        : { ok: true, automationId: 8, updatedAt: saved.updatedAt };
}

export function saveAutomationDefinitionAction({
    expectedStatus,
    updatedAt,
    ...values
}: SaveAutomationDefinitionPayload) {
    return save(
        {
            name: values.id ? 'automatic' : 'create',
            values,
            // A new automation has no version to compare.
            version: values.id ? updatedAt : '2026-12-26T09:00:00.125Z',
        },
        // The same rule as in `updateAutomationDefinition`.
        (stored) =>
            holdsValues(
                { ...loadedAutomation, ...stored },
                { ...values, status: expectedStatus },
            ),
    );
}

export function updateAutomationStatusAction(
    _automationId: number,
    status: string,
    updatedAt: string | null,
) {
    return save(
        { name: 'status', values: { status }, version: updatedAt, status },
        // Without the content it never vouches for an older version.
        () => false,
    );
}
