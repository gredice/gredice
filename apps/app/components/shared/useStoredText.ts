'use client';

import { useEffect, useRef } from 'react';

/**
 * Keeps a field with a `defaultValue` on the stored text until the admin types
 * in it. An open field ignores a later default. `recordId` is `undefined` until
 * the record is saved for the first time, and that keeps what was typed. Another
 * record does not.
 */
export function useStoredText(
    storedText: string,
    recordId: number | undefined,
) {
    const field = useRef<HTMLInputElement>(null);
    // The text of the field if nobody has typed since the last load or save.
    const untouched = useRef({ recordId, text: storedText });

    useEffect(() => {
        const { recordId: shownId, text } = untouched.current;
        const isOther = shownId !== undefined && shownId !== recordId;
        if (field.current && (isOther || field.current.value === text)) {
            field.current.value = storedText;
        }
        untouched.current = { recordId, text: storedText };
    }, [recordId, storedText]);

    return {
        field,
        untouchedText: () => untouched.current.text,
        /**
         * Text typed from now on is newer than the sent one, also when it is
         * the old stored text again. Call the result when the save is refused.
         */
        markSent(sentText: string) {
            const before = untouched.current;
            const sent = { ...before, text: sentText };
            untouched.current = sent;
            return () => {
                if (untouched.current === sent) untouched.current = before;
            };
        },
    };
}
