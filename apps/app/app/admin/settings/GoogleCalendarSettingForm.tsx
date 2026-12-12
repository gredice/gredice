'use client';

import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { Calendar, Down } from '@gredice/ui/icons';
import { useActionState, useState } from 'react';
import { updateGoogleCalendarSettingsAction } from '../../(actions)/googleCalendarSettingsActions';
import { SettingsCardBody } from './_components/SettingsCardBody';
import { SettingsCardFooter } from './_components/SettingsCardFooter';
import { SettingsFormMessage } from './_components/SettingsFormMessage';
import { SettingsStatusChip } from './_components/SettingsStatusChip';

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
    const [state, formAction, isPending] = useActionState(
        async (_previous: unknown, data: FormData) => {
            const result = await updateGoogleCalendarSettingsAction(null, data);
            if (result?.success) {
                setClientEmail(clientEmail.trim());
                setCalendarId(calendarId.trim());
                setPrivateKey('');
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
                                        label="Povezano"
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
                    <SettingsCardBody>
                        <p className="text-sm text-muted-foreground">
                            Novi zahtjevi za dostavu dodaju se u kalendar, a
                            otkazani se uklanjaju. Servisnom računu omogući
                            uređivanje događaja u tom kalendaru.
                        </p>
                        <div className="grid min-w-0 grid-cols-1 gap-4 @xl/settings:grid-cols-2">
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
                            <Input
                                name="calendarId"
                                label="ID kalendara"
                                placeholder="primary"
                                value={calendarId}
                                onChange={(event) =>
                                    setCalendarId(event.target.value)
                                }
                                autoComplete="off"
                                required
                                readOnly={isPending}
                                fullWidth
                            />
                        </div>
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
                                    setPrivateKey(event.target.value)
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
                                    : 'Ključ služi samo za sinkronizaciju dostava.'}
                            </p>
                        </div>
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
