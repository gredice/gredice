import type { SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Check, Warning } from '@gredice/ui/icons';
import { useState, useTransition } from 'react';
import { checkSocialSetupAction } from '../../../../../(actions)/socialAccountActions';

export function SocialSetupCheck({
    provider,
    accountKey,
    destination,
    allowed,
    canCheck,
}: {
    provider: SocialProvider;
    accountKey: string;
    destination: string;
    allowed: string;
    canCheck: boolean;
}) {
    const [pending, start] = useTransition();
    const [check, setCheck] =
        useState<Awaited<ReturnType<typeof checkSocialSetupAction>>>();
    const ready =
        check?.enabled &&
        !check.missing.length &&
        check.destinations !== 'blocked';
    function verify() {
        start(async () => {
            try {
                setCheck(
                    await checkSocialSetupAction(
                        provider,
                        accountKey,
                        destination,
                        allowed,
                    ),
                );
            } catch {
                setCheck(null);
            }
        });
    }
    return (
        <div className="space-y-2 border-t pt-4">
            <p className="text-muted-foreground">
                Gredice provjeravaju postavke poslužitelja bez slanja objave ili
                poruke. Valjanost tokena i dozvole na platformi provjeravaju se
                tek pri slanju.
            </p>
            <Button
                type="button"
                variant="outlined"
                fullWidth
                disabled={!canCheck}
                loading={pending}
                onClick={verify}
            >
                {pending
                    ? 'Provjeravam…'
                    : check
                      ? 'Ponovi provjeru'
                      : 'Provjeri postavke poslužitelja'}
            </Button>
            {!canCheck && (
                <p className="text-xs text-muted-foreground">
                    Prvo odaberi odredište i unesi ključ računa.
                </p>
            )}
            <div
                role="status"
                aria-label="Provjera postavki"
                className="space-y-2"
            >
                {check === null && (
                    <p>
                        Provjera nije uspjela. Provjeri unos pa pokušaj ponovno.
                    </p>
                )}
                {check && (
                    <>
                        <p className="flex items-center gap-2 font-medium">
                            {ready ? (
                                <Check
                                    className="size-4 shrink-0 text-green-700"
                                    aria-hidden
                                />
                            ) : (
                                <Warning
                                    aria-hidden
                                    className="size-4 shrink-0 text-amber-600"
                                />
                            )}
                            {ready
                                ? 'Poslužitelj ima potrebne postavke.'
                                : 'Potrebna je dodatna priprema.'}
                        </p>
                        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                            {!check.enabled && (
                                <li>
                                    Slanje je isključeno. Uključi ENABLED nakon
                                    postavljanja pristupa.
                                </li>
                            )}
                            {check.missing.length > 0 && (
                                <li>
                                    Nedostaje{' '}
                                    {check.missing
                                        .map((fields) => fields.join(' + '))
                                        .join(' ili ')}
                                    .
                                </li>
                            )}
                            {check.shared && (
                                <li>
                                    Koriste se zajednički podaci platforme.
                                    Provjeri pripadaju li ovom računu.
                                </li>
                            )}
                            {check.destinations === 'blocked' && (
                                <li>
                                    Provjeri popis ALLOWED_DESTINATIONS na
                                    poslužitelju. Ne dopušta sva odabrana
                                    odredišta.
                                </li>
                            )}
                            {check.destinations === 'unrestricted' && (
                                <li>Poslužitelj nema ograničenja odredišta.</li>
                            )}
                            {provider === 'tiktok' && (
                                <li>
                                    {check.privateTikTok
                                        ? 'Vidljivost na TikToku postavljena je na „Samo ja”.'
                                        : 'Za vidljivost provjeri postavku PRIVACY_LEVEL s autorom.'}
                                </li>
                            )}
                        </ul>
                    </>
                )}
            </div>
        </div>
    );
}
