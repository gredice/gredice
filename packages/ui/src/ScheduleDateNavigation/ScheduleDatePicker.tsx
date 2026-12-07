'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useTransition } from 'react';
import { CalendarDatePicker } from '../CalendarDatePicker/CalendarDatePicker';
import { cx } from '../utils';

export interface ScheduleDatePickerProps {
    /** Selected date as a `YYYY-MM-DD` key. */
    value: string;
    basePath: string;
    paramName: string;
    className?: string;
    children: ReactNode;
}

/**
 * Wraps the schedule date label in a button that opens a calendar and
 * navigates to the picked day.
 */
export function ScheduleDatePicker({
    value,
    basePath,
    paramName,
    className,
    children,
}: ScheduleDatePickerProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    function handleValueChange(nextValue: string) {
        if (!nextValue || nextValue === value) {
            return;
        }

        const separator = basePath.includes('?') ? '&' : '?';
        const href = `${basePath}${separator}${paramName}=${nextValue}`;
        startTransition(() => {
            // Typed routes cannot know the consumer's base path.
            router.push(href as Parameters<typeof router.push>[0]);
        });
    }

    return (
        <CalendarDatePicker
            align="center"
            value={value}
            onValueChange={handleValueChange}
            trigger={
                <button
                    type="button"
                    aria-busy={isPending || undefined}
                    title="Odaberi datum"
                    className={cx(
                        'rounded-md px-2 py-0.5 text-center transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                        isPending && 'opacity-60',
                        className,
                    )}
                >
                    {children}
                </button>
            }
        />
    );
}
