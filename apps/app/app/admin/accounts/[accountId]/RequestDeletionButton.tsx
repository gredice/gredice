'use client';

import { Button } from '@gredice/ui/Button';
import { Delete } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { useState, useTransition } from 'react';
import { sendDeleteAccountEmail } from '../../../(actions)/accountsActions';

export function RequestDeletionButton({ accountId }: { accountId: string }) {
    const [pending, startTransition] = useTransition();
    const [result, setResult] = useState<{ error: string | null }>();
    return (
        <div className="max-w-sm">
            <ModalConfirm
                title="Pošalji poveznicu za brisanje računa"
                header="Želite li poslati korisniku email s poveznicom za brisanje računa? Samo korisnik može potvrditi brisanje."
                expectedConfirm="Da"
                confirmLabel="Pošalji poveznicu"
                onConfirm={() => {
                    setResult(undefined);
                    startTransition(async () => {
                        try {
                            setResult(await sendDeleteAccountEmail(accountId));
                        } catch {
                            setResult({
                                error: 'Slanje poveznice nije potvrđeno. Pokušajte ponovno.',
                            });
                        }
                    });
                }}
                trigger={
                    <Button
                        variant="outlined"
                        color="danger"
                        loading={pending}
                        startDecorator={<Delete className="size-5 shrink-0" />}
                    >
                        Pošalji poveznicu za brisanje
                    </Button>
                }
            />
            {result && (
                <p
                    className="mt-2 text-sm"
                    role={result.error ? 'alert' : 'status'}
                >
                    {result.error ??
                        'Poveznica je poslana korisniku. Vrijedi 72 sata.'}
                </p>
            )}
        </div>
    );
}
