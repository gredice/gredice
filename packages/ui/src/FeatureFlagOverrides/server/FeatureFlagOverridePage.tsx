import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DebugPage } from '../../DebugPage';
import { Timer } from '../../icons';
import type { FeatureFlagOverrideAction } from '../featureFlagOverrideTypes';
import { FeatureFlagOverridePanel } from './FeatureFlagOverridePanel';
import type { createFeatureFlagOverrides } from './featureFlagOverrides';

export const metadata: Metadata = {
    title: 'Zastavice značajki',
    robots: { index: false, follow: false },
};

export function FeatureFlagOverridePage({
    appName,
    homePath,
    hasOverview,
    load,
    saveAction,
}: {
    appName: string;
    homePath?: string;
    hasOverview?: boolean;
    load: ReturnType<typeof createFeatureFlagOverrides>['load'];
    saveAction: FeatureFlagOverrideAction;
}) {
    return (
        <DebugPage
            appName={appName}
            homePath={homePath}
            activePage={hasOverview ? 'flags' : undefined}
        >
            <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-2">
                <h1 className="text-2xl font-bold tracking-tight">
                    Zastavice značajki
                </h1>
                <p className="flex items-center gap-2 text-sm text-foreground/70">
                    <Timer aria-hidden className="size-4 shrink-0" />
                    Promjene vrijede jedan sat u ovom pregledniku.
                </p>
            </div>
            <Suspense
                fallback={
                    <p
                        role="status"
                        className="rounded-2xl border bg-card p-5 text-sm"
                    >
                        Učitavanje zastavica…
                    </p>
                }
            >
                <FeatureFlagOverridePanel load={load} saveAction={saveAction} />
            </Suspense>
        </DebugPage>
    );
}
