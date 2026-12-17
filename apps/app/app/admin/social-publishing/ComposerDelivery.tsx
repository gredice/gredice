import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { CalendarDays, Check, Layers, Send } from '@gredice/ui/icons';
import { DropdownMenuItem } from '@gredice/ui/Menu';
import { SplitButton } from '@gredice/ui/SplitButton';
import type { SubmissionIntent } from '../../(actions)/socialPublishPayload';

const intents = [
    { value: 'queue', label: 'Dodaj u red', icon: Layers },
    { value: 'schedule', label: 'Zakaži', icon: CalendarDays },
    { value: 'publish', label: 'Objavi sada', icon: Send },
] as const;

export function ComposerDelivery({
    intent,
    initialScheduledAt,
    onIntentChange,
    onClose,
    count,
    pending,
    busy,
    blocked,
}: {
    intent: SubmissionIntent;
    initialScheduledAt?: string;
    onIntentChange: (intent: SubmissionIntent) => void;
    onClose: () => void;
    count: number;
    pending: boolean;
    busy: boolean;
    blocked: boolean;
}) {
    const action = intents.find((item) => item.value === intent) ?? intents[0];
    return (
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t bg-background p-4 sm:px-6">
            <div
                className="mr-auto w-full sm:w-auto"
                hidden={intent !== 'schedule'}
            >
                <Input
                    label="Zakazano vrijeme (lokalno)"
                    name="scheduledAt"
                    defaultValue={initialScheduledAt}
                    type="datetime-local"
                    fullWidth
                    required={intent === 'schedule'}
                    disabled={intent !== 'schedule' || busy || blocked}
                    className="dark:scheme-dark"
                />
            </div>
            {!blocked && intent !== 'schedule' && !!count && (
                <p className="mr-auto w-full text-xs text-muted-foreground sm:w-auto">
                    {intent === 'queue'
                        ? 'Automatsko slanje pri sljedećoj obradi reda.'
                        : 'Slanje odmah na odabrane kanale.'}
                </p>
            )}
            <Button
                type="button"
                className="px-2"
                variant="plain"
                disabled={busy}
                onClick={onClose}
            >
                {blocked ? 'Zatvori' : 'Odustani'}
            </Button>
            {!blocked && (
                <SplitButton
                    type="submit"
                    color="brand"
                    startDecorator={
                        <action.icon aria-hidden className="size-4" />
                    }
                    disabled={busy || !count}
                    loading={pending}
                    actionClassName="px-3"
                    dropdownLabel="Način slanja"
                    menuContent={intents.map(({ value, label, icon: Icon }) => (
                        <DropdownMenuItem
                            key={value}
                            className="gap-2"
                            onSelect={() => onIntentChange(value)}
                        >
                            <Icon aria-hidden className="size-4" />
                            {label}
                            {intent === value && (
                                <Check aria-hidden className="ml-auto size-4" />
                            )}
                        </DropdownMenuItem>
                    ))}
                >
                    {action.label}
                    {count > 1 && ` (${count})`}
                </SplitButton>
            )}
        </footer>
    );
}
