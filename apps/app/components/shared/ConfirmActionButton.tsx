'use client';

import { Button, type ButtonButtonProps } from '@gredice/ui/Button';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { unstable_rethrow } from 'next/navigation';
import {
    type ReactNode,
    useEffect,
    useRef,
    useState,
    useTransition,
} from 'react';

export type ConfirmActionButtonProps = Omit<
    ButtonButtonProps,
    'formAction' | 'onClick' | 'title' | 'type'
> & {
    /** Runs once, after the admin confirms. */
    action: () => Promise<unknown>;
    /** Label of the confirm button. Repeat the verb, e.g. "Obriši zalihu". */
    confirmLabel: string;
    /** Short name of the dialog for screen readers, e.g. "Brisanje zalihe". */
    dialogTitle: string;
    /** Shown next to the button when the action fails without its own text. */
    errorMessage?: string;
    /** What will happen, with real numbers, and whether it can be undone. */
    explanation: ReactNode;
    /** Text the admin has to type first. Only for very large deletions. */
    expectedConfirm?: string;
    promptLabel?: string;
    /** The question, with the name of the record. */
    question: string;
};

function failureMessage(result: unknown, fallback: string) {
    if (typeof result !== 'object' || result === null) {
        return null;
    }

    const failed =
        ('success' in result && result.success === false) ||
        ('ok' in result && result.ok === false);
    if (!failed) {
        return null;
    }
    if ('message' in result && typeof result.message === 'string') {
        return result.message;
    }
    if ('error' in result && typeof result.error === 'string') {
        return result.error;
    }
    return fallback;
}

/**
 * A button that asks before it runs an action that cannot be undone, moves
 * money or messages a customer.
 */
export function ConfirmActionButton({
    action,
    children,
    confirmLabel,
    dialogTitle,
    disabled,
    errorMessage = 'Radnja nije uspjela. Pokušaj ponovno.',
    explanation,
    expectedConfirm,
    fullWidth,
    loading = false,
    promptLabel,
    question,
    ...buttonProps
}: ConfirmActionButtonProps) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const isBusy = loading || isPending;
    const wrapper = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isPending) return;

        return () => {
            // The closing dialog could not focus the button while it was
            // disabled. Leave the focus where the admin has moved it.
            if (document.activeElement === document.body) {
                wrapper.current
                    ?.querySelector('button')
                    ?.focus({ preventScroll: true });
            }
        };
    }, [isPending]);

    function run() {
        setError(null);
        startTransition(async () => {
            try {
                setError(failureMessage(await action(), errorMessage));
            } catch (caught) {
                // A redirect after a successful action also arrives as an error.
                unstable_rethrow(caught);
                console.error('Confirmed action failed:', caught);
                setError(errorMessage);
            }
        });
    }

    const trigger = (
        <Button
            type="button"
            disabled={disabled || isBusy}
            fullWidth={fullWidth}
            loading={isBusy}
            {...buttonProps}
        >
            {children}
        </Button>
    );
    const shared = {
        title: dialogTitle,
        header: question,
        confirmLabel,
        onConfirm: run,
        trigger,
        children:
            typeof explanation === 'string' ? (
                <Typography level="body2">{explanation}</Typography>
            ) : (
                explanation
            ),
    };

    return (
        <div
            ref={wrapper}
            className={cx('inline-flex flex-col gap-1', fullWidth && 'w-full')}
        >
            {expectedConfirm ? (
                <ModalConfirm
                    {...shared}
                    expectedConfirm={expectedConfirm}
                    promptLabel={promptLabel}
                />
            ) : (
                <ModalConfirm {...shared} />
            )}
            {error ? (
                <Typography level="body3" color="danger" role="alert">
                    {error}
                </Typography>
            ) : null}
        </div>
    );
}
