'use client';

import { useActionState } from 'react';
import { Button } from '../Button';
import type {
    FeatureFlagOverrideAction,
    FeatureFlagOverrideRow,
} from './featureFlagOverrideTypes';

export function FeatureFlagOverrideForm({
    rows,
    saveAction,
}: {
    rows: FeatureFlagOverrideRow[];
    saveAction: FeatureFlagOverrideAction;
}) {
    const [result, action, pending] = useActionState(saveAction, null);

    return (
        <form action={action} aria-busy={pending}>
            <fieldset disabled={pending} className="flex flex-col gap-4">
                <legend className="sr-only">
                    Privremene vrijednosti zastavica
                </legend>
                <div className="divide-y overflow-hidden rounded-lg border bg-card">
                    {rows.map(
                        ({
                            key,
                            description,
                            effectiveLabel,
                            options,
                            selectedValue,
                        }) => (
                            <div
                                key={key}
                                className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center"
                            >
                                <div>
                                    <label
                                        htmlFor={key}
                                        className="break-all font-mono text-sm font-semibold"
                                    >
                                        {key}
                                    </label>
                                    {description && (
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            {description}
                                        </p>
                                    )}
                                    <p className="mt-1 text-sm">
                                        Trenutno · {effectiveLabel}
                                    </p>
                                </div>
                                <select
                                    key={selectedValue}
                                    id={key}
                                    name={key}
                                    defaultValue={selectedValue}
                                    className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                    <option value="">Zadana vrijednost</option>
                                    {options.map(({ value, label }) => (
                                        <option key={value} value={value}>
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ),
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" loading={pending}>
                        Spremi
                    </Button>
                    <Button
                        type="submit"
                        name="intent"
                        value="reset"
                        variant="outlined"
                    >
                        Vrati sve na zadano
                    </Button>
                </div>
            </fieldset>
            {result && (
                <p
                    className="mt-3 text-sm"
                    role={result.success ? 'status' : 'alert'}
                >
                    {result.message}
                </p>
            )}
        </form>
    );
}
