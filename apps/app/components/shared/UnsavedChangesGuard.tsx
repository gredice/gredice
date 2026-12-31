'use client';

import { useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';

function formSnapshot(form: HTMLFormElement) {
    return JSON.stringify(
        Array.from(new FormData(form), ([name, value]) => [
            name,
            typeof value === 'string'
                ? value
                : [value.name, value.size, value.lastModified],
        ]),
    );
}

// These all fire before the first change reaches the form.
const firstTouchEvents = ['pointerdown', 'focusin', 'keydown', 'beforeinput'];

/**
 * Put this inside a `<form>`. It asks before the admin leaves the page while
 * the form differs from how it was before they touched it or last saved it.
 * A button or `SelectItems` that changes the form has to be disabled while the
 * form saves: only typing, ticking and a native select are noticed then.
 */
export function UnsavedChangesGuard({
    failed = false,
    message,
}: {
    /** True while the last save failed, so the typed text still counts. */
    failed?: boolean;
    message?: string;
}) {
    const marker = useRef<HTMLSpanElement>(null);
    const untouched = useRef<string | null>(null);
    // The save on its way, and whether the admin has typed since it left.
    const save = useRef<{ sent: string; typed: boolean } | null>(null);
    const { pending } = useFormStatus();

    useEffect(() => {
        const form = marker.current?.closest('form');
        if (!form) return;

        function remember() {
            if (form && untouched.current === null) {
                untouched.current = formSnapshot(form);
            }
        }
        function noteTyping() {
            if (save.current) save.current.typed = true;
        }
        // Another form on the page can change the values saved in this one, so
        // an unchanged form starts again at the next touch. A form in a dialog
        // can fill in this one, and that is a change.
        function forgetUnchanged({ target }: SubmitEvent) {
            if (
                form &&
                target instanceof Element &&
                target !== form &&
                !target.closest('[role="dialog"], [role="alertdialog"]') &&
                untouched.current === formSnapshot(form)
            ) {
                untouched.current = null;
            }
        }

        for (const name of firstTouchEvents) {
            form.addEventListener(name, remember, true);
        }
        form.addEventListener('input', noteTyping);
        document.addEventListener('submit', forgetUnchanged);
        return () => {
            for (const name of firstTouchEvents) {
                form.removeEventListener(name, remember, true);
            }
            form.removeEventListener('input', noteTyping);
            document.removeEventListener('submit', forgetUnchanged);
        };
    }, []);

    useEffect(() => {
        if (pending) {
            const form = marker.current?.closest('form');
            if (form && !save.current) {
                save.current = { sent: formSnapshot(form), typed: false };
            }
            return;
        }
        if (save.current) {
            // Saved, but text typed meanwhile was not sent. Without any the
            // next touch starts from the saved values.
            if (!failed) {
                untouched.current = save.current.typed
                    ? save.current.sent
                    : null;
            }
            save.current = null;
        }
    }, [failed, pending]);

    useUnsavedChangesGuard(
        () => {
            const form = marker.current?.closest('form');
            const start = save.current?.sent ?? untouched.current;
            return Boolean(
                form && start !== null && start !== formSnapshot(form),
            );
        },
        message ? { message } : undefined,
    );

    return <span ref={marker} hidden />;
}
