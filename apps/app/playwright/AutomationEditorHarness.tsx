import type { AutomationModuleMetadata } from '@gredice/storage';
import { AutomationDetailLayout } from '../app/admin/automations/AutomationDetailLayout';
import { AutomationFlowEditor } from '../app/admin/automations/AutomationFlowEditor';
import { KnownPages } from '../src/KnownPages';
import { loadedAutomation } from './automationEditorActionsMock';
import { EditorPageFrame } from './EditorPageFrame';
import { useRefreshedRecord } from './recordServerMock';

const modules: AutomationModuleMetadata[] = [
    {
        key: 'trigger.scheduleMonthly',
        kind: 'trigger',
        title: 'Mjesečno',
        description: 'Jednom mjesečno',
        category: 'Raspored',
        configFields: [],
        dryRunSupported: true,
        mutatesData: false,
        retryable: false,
    },
    {
        key: 'action.log',
        kind: 'action',
        title: 'Zapis',
        description: 'Zapisuje poruku',
        category: 'Zapisi',
        configFields: [{ key: 'podaci', label: 'Podaci', type: 'json' }],
        dryRunSupported: true,
        mutatesData: false,
        retryable: false,
    },
];

/** An open automation, or with `isNew` the form of a new one. */
export function AutomationEditorHarness({ isNew = false }) {
    const refreshed = useRefreshedRecord();
    const { graph, id, key, maxConcurrentRuns, name, status } =
        loadedAutomation;
    const editor = (
        <AutomationFlowEditor
            automationId={isNew ? undefined : id}
            initialUpdatedAt={isNew ? undefined : refreshed.version}
            initialKey={isNew ? '' : key}
            initialName={name}
            initialDescription={null}
            initialStatus={isNew ? 'draft' : status}
            initialMaxConcurrentRuns={maxConcurrentRuns}
            maxConcurrentRunsLimit={5}
            initialGraph={graph}
            modules={modules}
        />
    );

    return (
        <EditorPageFrame
            path={
                isNew ? KnownPages.AutomationCreate : KnownPages.Automation(8)
            }
        >
            {isNew ? (
                editor
            ) : (
                <AutomationDetailLayout
                    editor={editor}
                    runs={<p>Nema izvršavanja.</p>}
                />
            )}
        </EditorPageFrame>
    );
}
