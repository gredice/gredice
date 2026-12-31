'use client';

import { Input, type InputProps } from '@gredice/ui/Input';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { dateTimeLocalToInstant, toDateTimeLocalValue } from './dateTimeLocal';

export type DateTimeFieldProps = Omit<
    InputProps,
    | 'defaultValue'
    | 'name'
    | 'onBlur'
    | 'onChange'
    | 'onKeyDown'
    | 'type'
    | 'value'
> & {
    /** The exact moment, not text without a time zone. */
    defaultValue?: Date | string | null;
    /** The form gets the exact moment under this name (ISO with a zone). */
    name?: string;
    /**
     * Called with the exact moment, or `null` when the field is emptied. While
     * a part of the date is missing, the last complete moment still counts.
     */
    onValueChange?: (value: string | null) => void;
};

function toInstant(value: Date | string | null | undefined) {
    if (!value) {
        return '';
    }

    const date = typeof value === 'string' ? new Date(value) : value;
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

/**
 * Date and time as shown on the admin's own clock. The server may run in
 * another time zone, so the form sends the exact moment instead of the typed
 * text. A moment nobody edited is sent back unchanged.
 */
export function DateTimeField({
    defaultValue,
    disabled,
    // Without a range the browser takes a year of two or five digits.
    max = '9999-12-31T23:59',
    min = '1900-01-01T00:00',
    name,
    onValueChange,
    ...props
}: DateTimeFieldProps) {
    const [isMounted, setIsMounted] = useState(false);
    const [typed, setTyped] = useState<string | null>(null);
    const [edited, setEdited] = useState<string | null>(null);

    // The server does not know the admin's time zone.
    useEffect(() => {
        setIsMounted(true);
    }, []);

    const original = toInstant(defaultValue);
    const originalText = isMounted ? toDateTimeLocalValue(original) : '';
    const moment = edited ?? original;

    function readMoment(event: SyntheticEvent<HTMLInputElement>) {
        const { validity, value } = event.currentTarget;
        const next =
            value === originalText ? original : dateTimeLocalToInstant(value);
        // A missing part or the first digits of a year are not an answer yet.
        const isUnfinished = validity.badInput || validity.rangeUnderflow;
        if (!isUnfinished && next !== moment) {
            setEdited(next);
            onValueChange?.(next || null);
        }
    }

    return (
        <>
            <Input
                {...props}
                type="datetime-local"
                disabled={disabled}
                max={max}
                min={min}
                value={typed ?? originalText}
                onChange={(event) => {
                    setTyped(event.target.value);
                    readMoment(event);
                }}
                // Removing the last part of an unfinished date is no change
                // for the browser, so look again on every key and on leaving.
                onBlur={readMoment}
                onKeyDown={readMoment}
            />
            {name ? (
                <input
                    type="hidden"
                    name={name}
                    disabled={disabled}
                    value={moment}
                />
            ) : null}
        </>
    );
}
