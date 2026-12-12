'use client';

import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { Close } from '@gredice/ui/icons';
import type { Route } from 'next';
import Form from 'next/form';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export function ListSearch({
    placeholder,
    name = 'q',
}: {
    placeholder: string;
    name?: string;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const query = params.get(name) ?? '';
    const preserved = new URLSearchParams(params.toString());
    for (const key of [name, 'page', 'cursor']) preserved.delete(key);

    return (
        <Form
            action={pathname as Route}
            role="search"
            className="flex w-full min-w-0 items-center gap-2 sm:max-w-md"
        >
            {Array.from(preserved, ([key, value]) => (
                <input
                    key={`${key}=${value}`}
                    type="hidden"
                    name={key}
                    value={value}
                />
            ))}
            <Input
                key={query}
                fullWidth
                type="search"
                placeholder={placeholder}
                aria-label={placeholder}
                name={name}
                defaultValue={query}
                className={
                    query
                        ? '[&_input::-webkit-search-cancel-button]:hidden'
                        : undefined
                }
                endDecorator={
                    query && (
                        <IconButton
                            type="button"
                            aria-label="Očisti pretragu"
                            onClick={() =>
                                router.push(
                                    `${pathname}${preserved.size ? `?${preserved}` : ''}` as Route,
                                    { scroll: false },
                                )
                            }
                        >
                            <Close className="size-4" />
                        </IconButton>
                    )
                }
            />
            <Button type="submit" variant="outlined">
                Traži
            </Button>
        </Form>
    );
}
