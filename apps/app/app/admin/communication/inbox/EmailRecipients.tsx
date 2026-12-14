import { IconButton } from '@gredice/ui/IconButton';
import { Clear } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { isEmailAddress, parseRecipients, recipientLabels } from './emailForm';

export function EmailRecipients({
    name,
    value,
    onChange,
    children,
    invalid,
}: {
    name: keyof typeof recipientLabels;
    value: string;
    onChange: (value: string) => void;
    children?: ReactNode;
    invalid?: boolean;
}) {
    // Committed addresses end in a comma. Keep partial input in the draft too.
    const split = value.lastIndexOf(',') + 1;
    const addresses = parseRecipients(value.slice(0, split));
    const input = value.slice(split);
    function commit(text: string) {
        const next = [...addresses, ...parseRecipients(text)];
        onChange(next.length ? `${next.join(',')},` : '');
    }
    const label = recipientLabels[name];
    return (
        <div className="flex items-start gap-2 border-b py-2 focus-within:border-ring">
            <label
                htmlFor={name}
                className="w-12 shrink-0 py-2 text-sm text-muted-foreground"
            >
                {label}
            </label>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                {addresses.map((address, index) => (
                    <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: Duplicate addresses must be independently removable.
                        key={address + index}
                        className={cx(
                            'flex max-w-full items-center gap-1 rounded-lg bg-muted pl-2.5 text-sm',
                            !isEmailAddress(address) &&
                                'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
                        )}
                    >
                        <span className="[overflow-wrap:anywhere]">
                            {address}
                        </span>
                        <IconButton
                            title={`Ukloni ${address}`}
                            size="sm"
                            type="button"
                            onClick={() => {
                                const next = addresses.filter(
                                    (_, i) => i !== index,
                                );
                                onChange([...next, input].join(','));
                                document.getElementById(name)?.focus();
                            }}
                        >
                            <Clear className="size-3.5" />
                        </IconButton>
                    </span>
                ))}
                <input
                    type="text"
                    inputMode="email"
                    autoCapitalize="off"
                    autoComplete="off"
                    spellCheck={false}
                    id={name}
                    name={name}
                    aria-invalid={invalid}
                    aria-required={name === 'to'}
                    placeholder={addresses.length ? '' : 'Email adresa'}
                    className={cx(
                        'h-9 min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground',
                        input || !addresses.length
                            ? 'basis-28'
                            : 'basis-3 focus:basis-28',
                    )}
                    value={input}
                    onChange={(event) => {
                        const text = event.target.value;
                        if (/[,;]/.test(text)) commit(text);
                        else onChange(value.slice(0, split) + text);
                    }}
                    onPaste={(event) => {
                        const text = event.clipboardData.getData('text');
                        if (!/[,;\r\n]/.test(text)) return;
                        event.preventDefault();
                        const target = event.currentTarget;
                        commit(
                            input.slice(0, target.selectionStart ?? 0) +
                                text +
                                input.slice(
                                    target.selectionEnd ?? input.length,
                                ),
                        );
                    }}
                    onBlur={() => {
                        if (input) commit(input);
                    }}
                    onKeyDown={(event) => {
                        if (
                            event.nativeEvent.isComposing ||
                            event.metaKey ||
                            event.ctrlKey
                        )
                            return;
                        if (
                            event.key === 'Enter' ||
                            (event.key === ' ' && isEmailAddress(input))
                        ) {
                            event.preventDefault();
                            if (input) commit(input);
                        }
                        if (
                            event.key === 'Backspace' &&
                            !input &&
                            addresses.length
                        ) {
                            event.preventDefault();
                            onChange(addresses.join(','));
                        }
                    }}
                />
            </div>
            {children}
        </div>
    );
}
