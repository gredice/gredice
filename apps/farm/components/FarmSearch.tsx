import { Search } from '@gredice/ui/icons';

export function FarmSearch({
    value,
    onChange,
    label,
    maxLength,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    maxLength?: number;
}) {
    return (
        <label className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border bg-card px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden
            />
            <input
                type="search"
                aria-label={label}
                placeholder={label}
                maxLength={maxLength}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-hidden placeholder:text-muted-foreground"
            />
        </label>
    );
}
