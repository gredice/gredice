'use client';

import { Button, type ButtonButtonProps } from '@gredice/ui/Button';
import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

export type SubmitButtonProps = Omit<ButtonButtonProps, 'type'> & {
    /** Replaces the label while the form is being sent, e.g. "Spremanje…". */
    pendingLabel?: ReactNode;
};

/**
 * Sends the `<form action={…}>` it sits in. It stays disabled until the save
 * is done, so a second click cannot create the same thing twice. A form with
 * its own `onSubmit` handler has to pass `loading`.
 */
export function SubmitButton({
    children,
    disabled,
    formAction,
    loading = false,
    name,
    pendingLabel,
    value,
    ...props
}: SubmitButtonProps) {
    const status = useFormStatus();

    // With several buttons in one form, only the pressed one shows progress.
    function isPressed() {
        if (!status.pending) {
            return false;
        }
        if (typeof formAction === 'function') {
            return status.action === formAction;
        }
        if (name) {
            return status.data.get(name) === String(value ?? '');
        }
        return true;
    }

    const showsProgress = loading || isPressed();

    return (
        <Button
            type="submit"
            disabled={disabled || loading || status.pending}
            formAction={formAction}
            loading={showsProgress}
            name={name}
            value={value}
            {...props}
        >
            {showsProgress && pendingLabel ? pendingLabel : children}
        </Button>
    );
}
