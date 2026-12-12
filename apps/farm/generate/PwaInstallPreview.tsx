import { AuthProvider } from '@gredice/ui/auth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useState } from 'react';
import { FarmTodayView } from '../app/FarmTodayView';
import type {
    FarmTodayData,
    FarmTodayOperationTask,
} from '../app/farmTodayModel';
import { FarmWeather } from '../app/weather/FarmWeather';
import { FarmAuthenticatedShell } from '../components/navigation/FarmAuthenticatedShell';

const nextNavigationRouter = {
    back: () => undefined,
    bfcacheId: 'farm-pwa-preview',
    forward: () => undefined,
    prefetch: () => undefined,
    push: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
} satisfies AppRouterInstance;

const focusTask = {
    actionTarget: {
        kind: 'operation',
        operationId: 701,
        expectedEntityId: 701,
        expectedTaskVersionEventId: 1,
    },
    imageUrl: '/assets/operation-icons/illustrated/pruning.webp',
    requestNote: 'Sačuvajte zdrave listove.',
    ageIndicator: {
        level: 'warning',
        label: 'Kasni 1 dan',
        title: 'Zadatak kasni jedan dan.',
    },
    assignment: 'mine',
    durationMinutes: 20,
    href: '/operations/701',
    key: 'operation:701',
    kind: 'operation',
    label: 'Obrezivanje · rajčica',
    location: {
        farmId: 1,
        groupKey: 'A12|garden-1|account-1',
        kind: 'raisedBed',
        label: 'Gredica A12 · pozicija 3',
        physicalId: 'A12',
        positionIndex: 2,
        positionNumber: 3,
        raisedBedId: 12,
    },
    occurredAt: null,
    operationId: 701,
    operationGroup: null,
    operationDefinitionAvailable: true,
    overdue: true,
    proofRequirements: { images: 'required', notes: 'none' },
    scheduledDate: '2026-07-15T08:00:00.000Z',
    state: 'actionable',
} satisfies FarmTodayOperationTask;

const queue = [
    ['Obrezivanje · rajčica', 'pruning', 'A12', 6],
    ['Zalijevanje', 'watterRaisedBed', 'B4', null],
    ['Berba · blitva', 'harvestPlant', 'B4', 2],
    ['Uklanjanje korova', 'cleanWeedsAroundRaisedBeds', 'B7', null],
    ['Pregled gredice', 'detailedRaisedBedInspection', 'B8', null],
] as const;
const previewData = {
    attentionItems: [],
    dataIssues: [],
    dateKey: '2026-07-15',
    focusQueue: [
        focusTask,
        ...queue.map(
            (
                [label, art, physicalId, positionNumber],
                index,
            ): FarmTodayOperationTask => ({
                ...focusTask,
                key: `operation:${702 + index}`,
                operationId: 702 + index,
                actionTarget: {
                    ...focusTask.actionTarget,
                    operationId: 702 + index,
                },
                ageIndicator: null,
                assignment: index >= 3 ? 'shared' : 'mine',
                durationMinutes: index === 0 ? 20 : 10,
                imageUrl: `/assets/operation-icons/illustrated/${art}.webp`,
                label,
                location: { ...focusTask.location, physicalId, positionNumber },
                overdue: false,
                requestNote: null,
            }),
        ),
    ],
    status: 'ready',
    summary: {
        assignedToMe: 4,
        completed: 3,
        countsComplete: true,
        overdue: 1,
        pendingVerification: 0,
        remaining: 6,
        remainingDuration: { complete: true, minutes: 80 },
        unassigned: 2,
    },
    workState: 'hasWork',
} satisfies FarmTodayData;

async function previewFarmer() {
    return {
        accountId: 'account-test',
        accounts: [{ accountId: 'account-test' }],
        id: 'farmer-test',
        displayName: 'Ana Marić',
        operationCompletionSyncMode: 'off' as const,
        role: 'farmer' as const,
        sessionIncarnation: 'session-test',
        userName: 'Ana Marić',
    };
}

export function PwaInstallPreview() {
    const [queryClient] = useState(
        () =>
            new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    return (
        <AppRouterContext.Provider value={nextNavigationRouter}>
            <QueryClientProvider client={queryClient}>
                <AuthProvider currentUserFactory={previewFarmer}>
                    <FarmAuthenticatedShell pathname="/">
                        <FarmTodayView
                            data={previewData}
                            headerActions={
                                <FarmWeather
                                    farms={[{ id: 1, name: 'Polje' }]}
                                />
                            }
                            taskActionContext={{
                                userId: 'farmer-test',
                                accountId: 'account-test',
                                sessionIncarnation: 'session-test',
                            }}
                        />
                    </FarmAuthenticatedShell>
                </AuthProvider>
            </QueryClientProvider>
        </AppRouterContext.Provider>
    );
}
