import { Avatar } from '@gredice/ui/Avatar';
import { Add, FileText, History } from '@gredice/ui/icons';

const snippets = [
    { label: 'Pozdrav', text: 'Pozdrav,\n\nhvala na javljanju!' },
    {
        label: 'Provjera narudžbe',
        text: 'Možete li nam poslati broj narudžbe kako bismo provjerili njezin status?',
    },
    {
        label: 'Provjera dostave',
        text: 'Molimo vas da nam potvrdite adresu za dostavu i broj telefona za kontakt.',
    },
    { label: 'Potpis', text: 'Lijep pozdrav,\n\nTim Gredice' },
];

export function EmailShortcuts({
    recipients,
    onAdd,
    onInsert,
    disabled,
}: {
    recipients: string[];
    onAdd: (address: string) => void;
    onInsert: (text: string) => void;
    disabled: boolean;
}) {
    return (
        <aside
            aria-label="Prečaci za pisanje"
            className="min-w-0 space-y-6 bg-muted/35 px-4 py-5 @xl/mail:grid @xl/mail:grid-cols-2 @xl/mail:gap-4 @xl/mail:space-y-0 @3xl/mail:block @3xl/mail:space-y-6 @3xl/mail:border-l"
        >
            <section className="min-w-0">
                <h2 className="mb-2 flex items-center gap-2 px-2 text-sm font-semibold">
                    <FileText className="size-4 text-muted-foreground" />
                    Brzi tekstovi
                </h2>
                {snippets.map(({ label, text }) => (
                    <button
                        type="button"
                        key={label}
                        disabled={disabled}
                        onClick={() => onInsert(text)}
                        title={text}
                        className="group flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-left text-sm hover:bg-muted focus-visible:bg-muted"
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block font-medium">{label}</span>
                            <span className="block truncate text-xs leading-5 text-muted-foreground">
                                {text}
                            </span>
                        </span>
                        <Add className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                    </button>
                ))}
            </section>
            {recipients.length > 0 && (
                <section className="min-w-0 border-t pt-5 @xl/mail:border-0 @xl/mail:pt-0 @3xl/mail:border-t @3xl/mail:pt-5">
                    <h2 className="mb-2 flex items-center gap-2 px-2 text-sm font-semibold">
                        <History className="size-4 text-muted-foreground" />
                        Nedavni primatelji
                    </h2>
                    {recipients.map((address) => (
                        <button
                            key={address}
                            type="button"
                            disabled={disabled}
                            title={address}
                            onClick={() => onAdd(address)}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-muted"
                        >
                            <Avatar
                                size="sm"
                                aria-hidden
                                className="border-none bg-emerald-100 font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
                            >
                                {address[0].toUpperCase()}
                            </Avatar>
                            <span className="truncate">{address}</span>
                        </button>
                    ))}
                </section>
            )}
        </aside>
    );
}
