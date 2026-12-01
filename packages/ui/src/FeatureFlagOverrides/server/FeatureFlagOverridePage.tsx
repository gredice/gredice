import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Button } from '../../Button';
import type { FeatureFlagOverrideAction } from '../featureFlagOverrideTypes';
import { FeatureFlagOverridePanel } from './FeatureFlagOverridePanel';
import type { createFeatureFlagOverrides } from './featureFlagOverrides';

export const metadata: Metadata = {
    title: 'Zastavice značajki',
    robots: { index: false, follow: false },
};

export function FeatureFlagOverridePage({
    appName,
    homePath = '/',
    load,
    saveAction,
}: {
    appName: string;
    homePath?: string;
    load: ReturnType<typeof createFeatureFlagOverrides>['load'];
    saveAction: FeatureFlagOverrideAction;
}) {
    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold">
                        Zastavice značajki · {appName}
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Promjene vrijede jedan sat u ovom pregledniku.
                    </p>
                </div>
                <Button
                    href={homePath}
                    navigation="document"
                    variant="outlined"
                >
                    Otvori aplikaciju
                </Button>
            </header>
            <Suspense fallback={<p role="status">Učitavanje zastavica…</p>}>
                <FeatureFlagOverridePanel load={load} saveAction={saveAction} />
            </Suspense>
        </div>
    );
}
