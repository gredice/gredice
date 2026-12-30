import { useState } from 'react';
import { ConfirmActionButton } from '../components/shared/ConfirmActionButton';
import { NextSignalBoundary } from './NextSignalBoundary';
import { nextSignal } from './nextSignal';

type Outcome = 'success' | 'refused' | 'broken' | 'redirected';

export function ConfirmActionButtonHarness({
    actionTime = 300,
    expectedConfirm,
    outcome = 'success',
}: {
    actionTime?: number;
    expectedConfirm?: string;
    outcome?: Outcome;
}) {
    const [runs, setRuns] = useState(0);
    const [outerSaves, setOuterSaves] = useState(0);

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                setOuterSaves((count) => count + 1);
            }}
        >
            <NextSignalBoundary>
                <ConfirmActionButton
                    action={async () => {
                        await new Promise((resolve) =>
                            setTimeout(resolve, actionTime),
                        );
                        setRuns((count) => count + 1);
                        if (outcome === 'broken') {
                            throw new Error('An error occurred in the server.');
                        }
                        if (outcome === 'redirected') {
                            throw nextSignal(
                                'NEXT_REDIRECT;push;/admin/inventory;307;',
                            );
                        }
                        return outcome === 'refused'
                            ? { success: false, message: 'Zaliha se koristi.' }
                            : { success: true };
                    }}
                    color="danger"
                    confirmLabel="Obriši zalihu"
                    dialogTitle="Brisanje zalihe"
                    errorMessage="Zaliha nije obrisana."
                    expectedConfirm={expectedConfirm}
                    explanation="Obrisat će se i 48 artikala. To se ne može poništiti."
                    promptLabel="Upiši naziv"
                    question="Obrisati zalihu „Sjeme”?"
                >
                    Obriši
                </ConfirmActionButton>
            </NextSignalBoundary>
            <input aria-label="Napomena" />
            <output>{`pokrenuto ${runs}, spremljeno ${outerSaves}`}</output>
        </form>
    );
}
