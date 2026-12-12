import { Input } from '../Input';
import { Search } from '../icons';
import { normalizeFilterText } from './model';

export function searchMatcher(query: string) {
    const words = normalizeFilterText(query).split(/\s+/);
    return (label: string) => {
        const text = normalizeFilterText(label);
        return words.every((word) => text.includes(word));
    };
}

export function FilterSearch({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <Input
            type="search"
            autoComplete="off"
            fullWidth
            className="md:h-9"
            aria-label={label}
            placeholder={label}
            maxLength={100}
            startDecorator={
                <Search
                    aria-hidden
                    className="ml-3 size-4 text-muted-foreground"
                />
            }
            value={value}
            onChange={(event) => onChange(event.target.value)}
        />
    );
}
