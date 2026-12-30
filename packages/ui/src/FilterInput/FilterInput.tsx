'use client';

import {
    type HTMLAttributes,
    type MouseEvent,
    useEffect,
    useRef,
    useState,
} from 'react';
import { useSearchParam } from '../hooks';
import { IconButton } from '../IconButton';
import { Input } from '../Input';
import { Close, Search } from '../icons';
import { cx } from '../utils';

export type FilterInputProps = Omit<
    HTMLAttributes<HTMLFormElement>,
    'onChange'
> & {
    searchParamName: string;
    fieldName: string;
    /**
     * If true, search updates immediately on input change.
     * If false (default), search updates on form submit.
     */
    instant?: boolean;
};

export function FilterInput({
    searchParamName,
    fieldName,
    instant = false,
    ...rest
}: FilterInputProps) {
    const [search, setSearch] = useSearchParam(searchParamName);
    const address = search ?? '';
    // The address waits for the page, so an instant field keeps its own text
    // and remembers which searches it asked for.
    const [typed, setTyped] = useState(address);
    const seenAddress = useRef(address);
    const asked = useRef(new Set<string>());
    const text = instant ? typed : search;

    useEffect(() => {
        if (!instant) return;

        const moved = address !== seenAddress.current;
        seenAddress.current = address;
        if (moved && (typed === address || !asked.current.has(address))) {
            // The last search arrived, or the address changed from outside.
            asked.current.clear();
            setTyped(address);
        } else if (typed !== address) {
            asked.current.add(typed);
            setSearch(typed);
        }
    }, [address, instant, setSearch, typed]);

    const handleSubmit = (data: FormData) => {
        const searchInput = data.get(fieldName);
        if (typeof searchInput === 'string') {
            setSearch(searchInput);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (instant) {
            setTyped(e.target.value);
        }
    };

    const handleClear = (event: MouseEvent<HTMLButtonElement>) => {
        if (instant) {
            setTyped('');
            return;
        }

        const input = event.currentTarget.form?.elements.namedItem(fieldName);
        if (input instanceof HTMLInputElement) {
            input.value = '';
        }
        setSearch('');
    };

    return (
        <form action={handleSubmit} {...rest}>
            <Input
                name={fieldName}
                value={instant ? typed : undefined}
                defaultValue={instant ? undefined : search}
                onChange={handleChange}
                placeholder="Pretraži..."
                startDecorator={
                    instant ? (
                        <Search className="size-5 shrink-0 ml-3" />
                    ) : (
                        <IconButton
                            className="hover:bg-neutral-300 ml-1 rounded-full aspect-square"
                            title="Pretraga"
                            type="submit"
                            size="sm"
                            variant="plain"
                        >
                            <Search className="size-5" />
                        </IconButton>
                    )
                }
                // Clear search
                endDecorator={
                    <IconButton
                        className={cx(
                            'hover:bg-neutral-300 mr-1 rounded-full aspect-square',
                            text ? 'visible' : 'invisible',
                        )}
                        title="Očisti pretragu"
                        onClick={handleClear}
                        size="sm"
                        variant="plain"
                    >
                        <Close className="size-5" />
                    </IconButton>
                }
                className="min-w-60"
                variant="soft"
            />
        </form>
    );
}
