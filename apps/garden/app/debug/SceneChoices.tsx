import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

export function SceneChoices<T extends string>({
    name,
    label,
    options,
    value,
    onChange,
}: {
    name: string;
    label: string;
    options: ReadonlyArray<{
        value: T;
        label: string;
        description: string;
        icon?: ReactNode;
    }>;
    value: T;
    onChange: (value: T) => void;
}) {
    const illustrated = options.some((option) => option.icon);
    const description = options.find(
        (option) => option.value === value,
    )?.description;

    return (
        <fieldset className="min-w-0">
            <legend className="mb-2 w-full">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-sm font-semibold">{label}</span>
                    <span className="text-xs text-foreground/70">
                        {description}
                    </span>
                </span>
            </legend>
            <div
                className={cx(
                    illustrated
                        ? 'grid grid-cols-3 gap-2 sm:grid-cols-6'
                        : 'flex flex-wrap gap-1 rounded-xl bg-muted p-1 dark:bg-background',
                )}
            >
                {options.map((option) => (
                    <label
                        key={option.value}
                        title={option.description}
                        className={cx(
                            'cursor-pointer',
                            !illustrated && 'flex-auto sm:flex-1',
                        )}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                            className="peer sr-only"
                        />
                        <span
                            className={cx(
                                'flex items-center justify-center rounded-lg text-sm font-medium transition-colors peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
                                illustrated
                                    ? 'flex-col gap-1 border py-2 hover:border-brand/50 peer-checked:border-brand peer-checked:bg-brand/10 peer-checked:text-brand peer-checked:ring-1 peer-checked:ring-brand'
                                    : 'min-h-9 px-1 max-[420px]:text-xs text-foreground/75 hover:bg-card/70 peer-checked:bg-card peer-checked:text-brand peer-checked:shadow-sm',
                            )}
                        >
                            {option.icon && (
                                <span aria-hidden className="[&>svg]:size-9">
                                    {option.icon}
                                </span>
                            )}
                            {option.label}
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
