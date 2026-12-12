import { Button } from '@gredice/ui/Button';
import { Upload } from '@gredice/ui/icons';
import { useRef, useState } from 'react';

export function GoogleServiceAccountImport({
    disabled,
    onImport,
}: {
    disabled: boolean;
    onImport: (email: string, key: string) => void;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [reading, setReading] = useState(false);
    const [error, setError] = useState(false);

    async function readAccount(file: File) {
        setReading(true);
        setError(false);
        try {
            if (file.size > 64 * 1024) throw new Error();
            const account: unknown = JSON.parse(await file.text());
            if (
                !account ||
                typeof account !== 'object' ||
                !('type' in account) ||
                account.type !== 'service_account' ||
                !('client_email' in account) ||
                typeof account.client_email !== 'string' ||
                !/^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/.test(
                    account.client_email,
                ) ||
                !('private_key' in account) ||
                typeof account.private_key !== 'string' ||
                !/^-----BEGIN PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PRIVATE KEY-----$/.test(
                    account.private_key.trim(),
                )
            )
                throw new Error();
            onImport(account.client_email, account.private_key.trim());
        } catch {
            setError(true);
        } finally {
            setReading(false);
        }
    }

    return (
        <div className="space-y-2">
            <input
                ref={input}
                hidden
                type="file"
                accept=".json,application/json"
                aria-label="JSON servisnog računa"
                disabled={disabled || reading}
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void readAccount(file);
                }}
            />
            <Button
                type="button"
                size="sm"
                variant="outlined"
                disabled={disabled}
                loading={reading}
                startDecorator={<Upload aria-hidden className="size-4" />}
                onClick={() => input.current?.click()}
            >
                Učitaj JSON servisnog računa
            </Button>
            <p className="text-xs text-muted-foreground">
                Datoteka se čita u pregledniku. Tek pri spremanju šalju se
                e-adresa, ključ i ID kalendara.
            </p>
            {error && (
                <p
                    role="alert"
                    className="text-sm text-red-700 dark:text-red-300"
                >
                    Odaberi JSON ključ Google servisnog računa s poljima
                    client_email i private_key ili unesi podatke ručno.
                </p>
            )}
        </div>
    );
}
