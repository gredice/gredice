import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useState } from 'react';
import { ApprovalTaskList } from '../app/admin/approvals/ApprovalTaskList';
import type { AdminApprovalTask } from '../src/approvalTasks';

const wateringTask: AdminApprovalTask = {
    id: 'operation:water',
    kind: 'scheduleOperationVerification',
    operationId: 42,
    expectedEntityId: 5,
    expectedTaskVersionEventId: 10,
    operationDefinition: {
        information: { label: 'Zalijevanje gredice' },
        attributes: { category: { information: { name: 'watering' } } },
        image: null,
    },
    title: 'Verifikacija radnje',
    description: 'Zalijevanje gredice',
    completedBy: 'Vrtlar',
    receivedAt: new Date('2026-09-08T19:00:00Z'),
};

const tasks: AdminApprovalTask[] = [
    {
        id: 'approval:bean',
        kind: 'plantStatusRequest',
        requestId: 'bean',
        title: 'Promjena stanja biljke',
        description: 'Polje 15: Grah Borlotto lingua di fuoco nano',
        plantImageUrl: 'https://images.example.test/bean.png',
        raisedBedId: 301,
        raisedBedPhysicalId: '2',
        currentStatus: 'firstFlowers',
        requestedStatus: 'firstFruitSet',
        requestedBy: 'AI analiza gredice',
        note: 'Na grahu su vidljive formirane mahune.',
        receivedAt: new Date('2026-09-11T21:35:00Z'),
    },
    {
        id: 'approval:tomato',
        kind: 'plantStatusRequest',
        requestId: 'tomato',
        title: 'Promjena stanja biljke',
        description: 'Polje 18: Rajčica saint pierre',
        raisedBedId: 301,
        raisedBedPhysicalId: '2',
        currentStatus: 'sprouted',
        requestedStatus: 'firstFlowers',
        requestedBy: 'AI analiza gredice',
        note: [
            'AI analiza fotografija gredice predlaže promjenu stanja biljke.',
            'Izvor: operationCompletion.',
            'Event ID: 86250.',
            'Polje: 18.',
            'Promjena: Proklijala -> Prvi cvjetovi.',
            'Pouzdanost: 98%.',
            'Dokaz: Na rajčici su vidljivi prvi žuti cvjetovi.',
        ].join('\n'),
        receivedAt: new Date('2026-09-08T19:11:00Z'),
    },
    { ...wateringTask, raisedBedId: 118 },
    {
        id: 'planting:carrot',
        kind: 'schedulePlantingVerification',
        expectedPlantCycleEventId: 20,
        expectedPlantCycleVersionEventId: 25,
        expectedPlantSortId: 50,
        raisedBedId: 118,
        positionIndex: 8,
        title: 'Verifikacija sijanja',
        description: 'Polje 9: Mrkva chantenay',
        receivedAt: new Date('2026-09-04T21:13:00Z'),
    },
];

const harvestedSpinach: AdminApprovalTask = {
    id: 'approval:spinach',
    kind: 'plantStatusRequest',
    requestId: 'spinach',
    title: 'Promjena stanja biljke',
    description: 'Polje 6: Špinat matador',
    raisedBedId: 320,
    raisedBedPhysicalId: '2',
    currentStatus: 'readyForHarvest',
    requestedStatus: 'harvested',
    requestedBy: 'Automatizacija nakon berbe',
    receivedAt: new Date('2026-09-03T19:00:00Z'),
};

export function ApprovalTaskListHarness({
    single = false,
    grouped = false,
    longQueue = false,
}: {
    single?: boolean;
    grouped?: boolean;
    longQueue?: boolean;
}) {
    const [version, setVersion] = useState(0);
    const [refreshCount, setRefreshCount] = useState(0);
    const visibleTasks = longQueue
        ? Array.from({ length: 25 }, (_, i) =>
              tasks.map((task) => ({
                  ...task,
                  id: `${task.id}-${i}`,
                  raisedBedId: 300 + i,
                  raisedBedPhysicalId: String(i + 1),
              })),
          ).flat()
        : single
          ? [wateringTask]
          : grouped
            ? [
                  {
                      ...harvestedSpinach,
                      id: 'approval:lettuce',
                      requestId: 'lettuce',
                      description: 'Polje 1: Salata',
                      raisedBedId: 400,
                      raisedBedPhysicalId: '10',
                      receivedAt: new Date('2026-09-12T19:00:00Z'),
                  },
                  ...tasks,
                  harvestedSpinach,
                  { ...wateringTask, id: 'operation:farm', operationId: 43 },
              ]
            : tasks;
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'approval-task-list',
                back() {},
                forward() {},
                refresh() {
                    setRefreshCount((current) => current + 1);
                },
                push() {},
                replace() {},
                prefetch() {},
            }}
        >
            <div className="bg-background p-4 text-foreground">
                <span hidden data-testid="approval-refresh-count">
                    {refreshCount}
                </span>
                <ApprovalTaskList
                    loadBedDetails={async (id) => ({
                        name: `Pokusna gredica #${id}`,
                        status: 'Aktivna',
                        weeds: 'Bez korova',
                        images: [
                            {
                                src: 'https://images.example.test/bean.png',
                                alt: 'Fotografija gredice',
                                dateLabel: '1. 9. 2026.',
                            },
                        ],
                    })}
                    items={visibleTasks.map((task) => {
                        const versionedTask =
                            task.kind === 'scheduleOperationVerification'
                                ? {
                                      ...task,
                                      expectedTaskVersionEventId:
                                          task.expectedTaskVersionEventId +
                                          version,
                                  }
                                : task;
                        async function action(decision: string) {
                            const response = await fetch(
                                '/approval-test-action',
                                {
                                    method: 'POST',
                                    body: JSON.stringify({
                                        id: task.id,
                                        decision,
                                    }),
                                },
                            );
                            if (!response.ok) throw new Error('Request failed');
                            return response.json();
                        }
                        return {
                            task: versionedTask,
                            approveAction: () => action('approve'),
                            rejectAction:
                                task.kind === 'plantStatusRequest'
                                    ? () => action('reject')
                                    : undefined,
                        };
                    })}
                />
                <button
                    type="button"
                    onClick={() => setVersion((current) => current + 1)}
                >
                    Nova verzija radnje
                </button>
            </div>
        </AppRouterContext.Provider>
    );
}
