'use client';

import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { Calendar, Down, ExternalLink } from '@gredice/ui/icons';
import { useActionState, useState } from 'react';
import { updateGoogleCalendarSettingsAction } from '../../(actions)/googleCalendarSettingsActions';
import { SettingsCardBody } from './_components/SettingsCardBody';
import { SettingsCardFooter } from './_components/SettingsCardFooter';
import { SettingsFormMessage } from './_components/SettingsFormMessage';
import { SettingsStatusChip } from './_components/SettingsStatusChip';
import { GoogleServiceAccountImport } from './integrations/_components/GoogleServiceAccountImport';
import { SetupStepTitle } from './integrations/_components/SetupStepTitle';

type GoogleCalendarSettingFormProps = {
    initialClientEmail?: string;
    initialCalendarId?: string;
    hasPrivateKey: boolean;
};

export function GoogleCalendarSettingForm({
    initialClientEmail,
    initialCalendarId,
    hasPrivateKey,
}: GoogleCalendarSettingFormProps) {
    const [clientEmail, setClientEmail] = useState(initialClientEmail ?? '');
    const [calendarId, setCalendarId] = useState(initialCalendarId ?? '');
    const [privateKey, setPrivateKey] = useState('');
    const [imported, setImported] = useState(false);
    const [state, formAction, isPending] = useActionState(
        async (_previous: unknown, data: FormData) => {
            if (imported) data.set('privateKey', privateKey);
            const result = await updateGoogleCalendarSettingsAction(null, data);
            if (result?.success) {
                setClientEmail(clientEmail.trim());
                setCalendarId(calendarId.trim());
                setPrivateKey('');
                setImported(false);
            }
            return result;
        },
        null,
    );

    return (
        <Card className="overflow-clip p-0">
            <details className="group">
                <summary className="cursor-pointer list-none p-4 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300">
                            <Calendar aria-hidden className="size-6" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <h3 className="text-base font-semibold">
                                    Google kalendar
                                </h3>
                                {hasPrivateKey && (
                                    <SettingsStatusChip
                                        connected
                                        label="Postavljeno"
                                    />
                                )}
                            </div>
                            <p className="mt-0.5 text-sm text-muted-foreground wrap-anywhere">
                                {initialCalendarId ??
                                    'Sinkronizacija dostava i preuzimanja'}
                            </p>
                        </div>
                        <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium">
                            <span className="group-open:hidden">
                                {hasPrivateKey ? 'Uredi' : 'Poveži'}
                            </span>
                            <span className="hidden group-open:inline">
                                Sakrij
                            </span>
                            <Down
                                aria-hidden
                                className="size-4 text-muted-foreground group-open:rotate-180"
                            />
                        </span>
                    </div>
                </summary>
                <form action={formAction} className="border-t">
                    <SettingsCardBody className="divide-y space-y-0 wrap-anywhere">
                        <section className="space-y-3 pb-5">
                            <SetupStepTitle step={1} level={4}>
                                Pripremi servisni račun
                            </SetupStepTitle>
                            <p className="text-sm text-muted-foreground">
                                U projektu Google Cloud uključi Google Calendar
                                API. U postavkama servisnog računa otvori Keys →
                                Add key → Create new key i odaberi JSON.
                            </p>
                            <Button
                                variant="link"
                                href="https://console.cloud.google.com/iam-admin/serviceaccounts"
                                navigation="document"
                                target="_blank"
                                rel="noreferrer"
                                endDecorator={
                                    <ExternalLink
                                        className="size-3.5"
                                        aria-hidden
                                    />
                                }
                            >
                                Otvori servisne račune
                            </Button>
                            {imported ? (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 p-3 text-sm">
                                    <p className="min-w-0">
                                        Ključ je učitan za{' '}
                                        <strong>{clientEmail}</strong>.
                                    </p>
                                    <Button
                                        type="button"
                                        disabled={isPending}
                                        variant="outlined"
                                        size="sm"
                                        onClick={() => {
                                            setPrivateKey('');
                                            setClientEmail(
                                                initialClientEmail ?? '',
                                            );
                                            setImported(false);
                                        }}
                                    >
                                        Odustani od uvoza
                                    </Button>
                                    <input
                                        type="hidden"
                                        name="clientEmail"
                                        value={clientEmail}
                                    />
                                </div>
                            ) : (
                                <>
                                    <GoogleServiceAccountImport
                                        disabled={isPending}
                                        onImport={(email, key) => {
                                            setClientEmail(email);
                                            setPrivateKey(key);
                                            setImported(true);
                                        }}
                                    />
                                    <p className="text-sm font-medium">
                                        Ili unesi podatke ručno
                                    </p>
                                    <Input
                                        name="clientEmail"
                                        label="E-adresa Google servisnog računa"
                                        type="email"
                                        placeholder="sync@vrt.iam.gserviceaccount.com"
                                        value={clientEmail}
                                        onChange={(event) =>
                                            setClientEmail(event.target.value)
                                        }
                                        autoComplete="off"
                                        required
                                        readOnly={isPending}
                                        fullWidth
                                    />
                                    <div className="space-y-1">
                                        <label
                                            htmlFor="google-calendar-private-key"
                                            className="block text-sm font-medium"
                                        >
                                            Privatni ključ
                                        </label>
                                        <textarea
                                            id="google-calendar-private-key"
                                            name="privateKey"
                                            value={privateKey}
                                            onChange={(event) =>
                                                setPrivateKey(
                                                    event.target.value,
                                                )
                                            }
                                            placeholder={
                                                hasPrivateKey
                                                    ? 'Ključ je spremljen'
                                                    : '-----BEGIN PRIVATE KEY-----'
                                            }
                                            rows={3}
                                            autoComplete="off"
                                            spellCheck={false}
                                            required={!hasPrivateKey}
                                            readOnly={isPending}
                                            aria-describedby="google-calendar-private-key-help"
                                            className="block w-full rounded-md border border-input bg-field px-3 py-2 font-mono text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                                        />
                                        <p
                                            id="google-calendar-private-key-help"
                                            className="text-xs text-muted-foreground"
                                        >
                                            {hasPrivateKey
                                                ? 'Ostavi prazno ako želiš zadržati postojeći ključ.'
                                                : 'Kopiraj vrijednost polja private_key uključujući prvi i posljednji redak.'}
                                        </p>
                                    </div>
                                </>
                            )}
                        </section>
                        <section className="space-y-3 py-5">
                            <SetupStepTitle step={2} level={4}>
                                Podijeli kalendar za dostave
                            </SetupStepTitle>
                            <p className="text-sm text-muted-foreground">
                                U postavkama Google kalendara odaberi kalendar
                                za dostave. U odjeljku za dijeljenje dodaj{' '}
                                <strong className="select-all text-foreground">
                                    {clientEmail.trim() ||
                                        'e-adresu servisnog računa iz prvog koraka'}
                                </strong>{' '}
                                i dopusti uređivanje događaja.
                            </p>
                            <Button
                                href="https://calendar.google.com/calendar/u/0/r/settings"
                                navigation="document"
                                target="_blank"
                                rel="noreferrer"
                                variant="link"
                                endDecorator={
                                    <ExternalLink
                                        className="size-3.5"
                                        aria-hidden
                                    />
                                }
                            >
                                Otvori postavke kalendara
                            </Button>
                        </section>
                        <section className="space-y-3 pt-5">
                            <SetupStepTitle step={3} level={4}>
                                Odaberi odredište za dostave
                            </SetupStepTitle>
                            <p className="text-sm text-muted-foreground">
                                U postavkama istog kalendara otvori Integracija
                                kalendara i kopiraj ID kalendara. Gredice će u
                                njega dodavati nove zahtjeve za dostavu i
                                uklanjati otkazane.
                            </p>
                            <Input
                                name="calendarId"
                                label="ID kalendara"
                                placeholder="dostave@group.calendar.google.com"
                                value={calendarId}
                                onChange={(event) =>
                                    setCalendarId(event.target.value)
                                }
                                autoComplete="off"
                                required
                                readOnly={isPending}
                                fullWidth
                            />
                        </section>
                    </SettingsCardBody>
                    <SettingsCardFooter>
                        <SettingsFormMessage state={state} />
                        <Button type="submit" loading={isPending}>
                            {isPending
                                ? 'Spremanje…'
                                : hasPrivateKey
                                  ? 'Spremi promjene'
                                  : 'Poveži kalendar'}
                        </Button>
                    </SettingsCardFooter>
                </form>
            </details>
        </Card>
    );
}
