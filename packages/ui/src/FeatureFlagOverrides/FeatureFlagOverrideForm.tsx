'use client';

import { useActionState, useState } from 'react';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { Input } from '../Input';
import { Down, Reset, Save, Search } from '../icons';
import { cx } from '../utils';
import type {
    FeatureFlagOverrideAction,
    FeatureFlagOverrideResult,
    FeatureFlagOverrideRow,
} from './featureFlagOverrideTypes';

const columns =
    'items-center gap-3 px-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_7rem_13rem]';

export function FeatureFlagOverrideForm({
    rows,
    saveAction,
}: {
    rows: FeatureFlagOverrideRow[];
    saveAction: FeatureFlagOverrideAction;
}) {
    const [search, setSearch] = useState('');
    const [edits, setEdits] = useState<Record<string, string>>({});
    const [result, action, pending] = useActionState<
        FeatureFlagOverrideResult,
        FormData
    >(async (previous, data) => {
        const response = await saveAction(previous, data);
        if (response?.success) setEdits({});
        return response;
    }, null);

    if (!rows.length) {
        return (
            <p className="rounded-2xl border bg-card p-5 text-sm">
                Nema dostupnih zastavica.
            </p>
        );
    }

    const searchable = rows.length > 5;
    const query = searchable ? search.trim().toLowerCase() : '';
    const matches = (row: FeatureFlagOverrideRow) =>
        row.key.toLowerCase().includes(query) ||
        row.description?.toLowerCase().includes(query);
    const changed = rows.filter(
        ({ key, selectedValue }) =>
            (edits[key] ?? selectedValue) !== selectedValue,
    ).length;

    return (
        <div className="rounded-2xl border bg-card shadow-xs">
            <div
                className={cx(
                    columns,
                    'rounded-t-2xl border-b bg-muted/40 py-3 text-sm font-medium text-foreground/70',
                    searchable ? 'grid' : 'hidden md:grid',
                )}
            >
                {searchable ? (
                    <Input
                        aria-label="Pretraži zastavice"
                        placeholder="Pretraži zastavice"
                        type="search"
                        className="w-full rounded-lg bg-card text-foreground sm:max-w-sm"
                        startDecorator={
                            <Search
                                aria-hidden
                                className="ml-3 size-4 shrink-0 text-foreground/60"
                            />
                        }
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                ) : (
                    <span>Zastavica</span>
                )}
                <span className="hidden md:block">Trenutno</span>
                <span className="hidden md:block">Privremena vrijednost</span>
            </div>
            {/* React resets native fields even when an action returns a validation error.
                Only the saved rows and our pending edits should control the selects. */}
            <form
                action={action}
                aria-busy={pending}
                onReset={(event) => event.preventDefault()}
            >
                <fieldset disabled={pending} className="min-w-0">
                    <legend className="sr-only">
                        Privremene vrijednosti zastavica
                    </legend>
                    {!rows.some(matches) && (
                        <p
                            role="status"
                            className="p-6 text-center text-sm text-foreground/70"
                        >
                            Nema zastavica za ovaj upit.
                            <Button
                                type="button"
                                variant="link"
                                color="brand"
                                className="ml-2"
                                onClick={() => setSearch('')}
                            >
                                Očisti pretragu
                            </Button>
                        </p>
                    )}
                    {/* Keep filtered selects mounted so the server receives every declared flag. */}
                    {rows.map((row) => {
                        const {
                            key,
                            description,
                            effectiveLabel,
                            options,
                            selectedValue,
                        } = row;
                        const value = edits[key] ?? selectedValue;
                        return (
                            <div
                                key={key}
                                className={cx(
                                    columns,
                                    'grid-cols-[auto_minmax(0,1fr)] border-b py-3.5 last:border-0',
                                    matches(row) ? 'grid' : 'hidden',
                                    value !== selectedValue && 'bg-brand/5',
                                )}
                            >
                                <div className="col-span-2 min-w-0 md:col-span-1">
                                    <label
                                        htmlFor={key}
                                        className="block font-mono text-sm font-semibold [overflow-wrap:anywhere]"
                                    >
                                        {key}
                                    </label>
                                    {description && (
                                        <p className="mt-1 text-sm text-foreground/70">
                                            {description}
                                        </p>
                                    )}
                                </div>
                                <div
                                    className="flex items-center gap-2"
                                    id={`${key}-current`}
                                >
                                    <span className="sr-only">Trenutno</span>
                                    <Chip
                                        size="sm"
                                        variant="soft"
                                        color={
                                            effectiveLabel === 'On'
                                                ? 'success'
                                                : 'neutral'
                                        }
                                        className="gap-1.5 px-2 dark:bg-background"
                                        startDecorator={
                                            <span
                                                className={cx(
                                                    'size-1.5 rounded-full',
                                                    effectiveLabel === 'On'
                                                        ? 'bg-brand'
                                                        : 'bg-foreground/40',
                                                )}
                                            />
                                        }
                                    >
                                        {effectiveLabel}
                                    </Chip>
                                </div>
                                <div className="relative min-w-0">
                                    <select
                                        id={key}
                                        name={key}
                                        aria-describedby={`${key}-current`}
                                        value={value}
                                        onChange={(event) =>
                                            setEdits({
                                                ...edits,
                                                [key]: event.target.value,
                                            })
                                        }
                                        className={cx(
                                            'h-10 w-full cursor-pointer appearance-none rounded-lg border bg-card pr-9 pl-3 text-sm focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60',
                                            value
                                                ? 'border-brand/60 font-medium text-brand'
                                                : 'border-foreground/20 hover:border-foreground/40',
                                        )}
                                    >
                                        <option value="">
                                            Zadana vrijednost
                                        </option>
                                        {options.map(({ value, label }) => (
                                            <option key={value} value={value}>
                                                {label}
                                            </option>
                                        ))}
                                    </select>
                                    <Down
                                        aria-hidden
                                        className="pointer-events-none absolute top-3 right-3 size-4"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </fieldset>
                <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t bg-card px-3 py-3 sm:px-6 sm:py-4">
                    {result && !pending && (!result.success || !changed) ? (
                        <p
                            className={cx(
                                'mr-auto w-full text-sm sm:w-auto',
                                result.success
                                    ? 'text-brand'
                                    : 'text-red-700 dark:text-red-300',
                            )}
                            role={result.success ? 'status' : 'alert'}
                        >
                            {result.message}
                        </p>
                    ) : (
                        changed > 0 && (
                            <p
                                className="mr-auto w-full text-sm sm:w-auto"
                                role="status"
                            >
                                Nespremljene promjene · {changed}
                            </p>
                        )
                    )}
                    <Button
                        type="submit"
                        loading={pending}
                        className="rounded-lg px-2 sm:px-4"
                        color="brand"
                        startDecorator={<Save aria-hidden className="size-4" />}
                    >
                        Spremi
                    </Button>
                    <Button
                        type="submit"
                        name="intent"
                        value="reset"
                        variant="plain"
                        className="px-1 sm:px-2"
                        disabled={pending}
                        startDecorator={
                            <Reset aria-hidden className="size-4" />
                        }
                    >
                        Vrati sve na zadano
                    </Button>
                </div>
            </form>
        </div>
    );
}
