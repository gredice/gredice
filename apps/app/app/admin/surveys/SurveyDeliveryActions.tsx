'use client';
import { Button } from '@gredice/ui/Button';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { useState, useTransition } from 'react';
import { repeatSurveyDeliveryAction } from './actions';
export function SurveyDeliveryActions({
    surveyId,
    sendId,
    retry,
    remind,
}: {
    surveyId: string;
    sendId: string;
    retry: boolean;
    remind: boolean;
}) {
    const [message, setMessage] = useState<string>();
    const [pending, start] = useTransition();
    return (
        <div className="flex flex-wrap gap-2">
            {(['retry', 'reminder'] as const).map((mode) => {
                if (mode === 'retry' ? !retry : !remind) return null;
                const label =
                    mode === 'retry' ? 'Nastavi slanje' : 'Pošalji podsjetnik';
                return (
                    <ModalConfirm
                        key={mode}
                        title={label}
                        header={`${label}?`}
                        confirmLabel={label}
                        trigger={
                            <Button
                                size="xs"
                                disabled={pending}
                                variant="outlined"
                            >
                                {label}
                            </Button>
                        }
                        onConfirm={() =>
                            start(async () => {
                                try {
                                    const result =
                                        await repeatSurveyDeliveryAction(
                                            surveyId,
                                            sendId,
                                            mode,
                                        );
                                    setMessage(result.message);
                                } catch {
                                    setMessage(
                                        'Radnja nije potvrđena. Provjeri povijest slanja.',
                                    );
                                }
                            })
                        }
                    >
                        {mode === 'retry'
                            ? 'Poslat će se neobrađene i ponoviti neuspjele isporuke otvorenih anketa (do 100). Nepotvrđene isporuke ostaju na čekanju.'
                            : 'Jedna obavijest u aplikaciji za neispunjene ankete poslane prije barem 24 sata (do 100).'}
                    </ModalConfirm>
                );
            })}
            {message && (
                <span role="status" className="text-sm">
                    {message}
                </span>
            )}
        </div>
    );
}
