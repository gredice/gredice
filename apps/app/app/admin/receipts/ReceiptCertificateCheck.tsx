'use client';

import { useActionState } from 'react';
import { SubmitButton } from '../../../components/shared/SubmitButton';
import { checkCertificateAction } from './checkCertificateAction';

const dateTime = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Zagreb',
});

export function ReceiptCertificateCheck() {
    const [result, action, pending] = useActionState(
        checkCertificateAction,
        null,
    );
    const check = result?.check;
    return (
        <form action={action} className="space-y-2">
            <SubmitButton size="sm" variant="outlined" pendingLabel="Provjera…">
                Provjeri certifikat za fiskalizaciju
            </SubmitButton>
            <div role="status" className="text-sm">
                {!pending && result && (
                    <div className="space-y-1 rounded-lg border p-3">
                        {result.environment && (
                            <p className="font-medium">
                                {result.environment === 'prod'
                                    ? 'Produkcijsko okruženje'
                                    : 'Testno okruženje (EDUC)'}
                            </p>
                        )}
                        {result.error && (
                            <p className="text-destructive">{result.error}</p>
                        )}
                        {check && (
                            <>
                                <p>
                                    Izdavatelj certifikata:{' '}
                                    {check.issuer || 'Nepoznat'}
                                </p>
                                <p>
                                    Razdoblje valjanosti:{' '}
                                    {dateTime.format(check.validFrom)} –{' '}
                                    {dateTime.format(check.validTo)} (Zagreb)
                                </p>
                                {!check.withinValidityPeriod && (
                                    <p className="text-destructive">
                                        Certifikat je istekao ili još ne
                                        vrijedi.
                                    </p>
                                )}
                                <p>
                                    {check.keyMatches
                                        ? 'Privatni ključ odgovara certifikatu.'
                                        : 'Privatni ključ ne odgovara certifikatu.'}
                                </p>
                                {check.keyMatches && (
                                    <p>
                                        {check.signatureVerified
                                            ? 'Probni XML potpis uspješno je provjeren.'
                                            : 'Provjera probnog XML potpisa nije uspjela.'}
                                    </p>
                                )}
                            </>
                        )}
                        <p className="text-muted-foreground">
                            Provjera se izvodi na poslužitelju bez slanja računa
                            u CIS.
                        </p>
                    </div>
                )}
            </div>
        </form>
    );
}
