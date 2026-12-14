'use client';

import { advent2026SurveyKey } from '@gredice/storage/adventPhysicalGiftSurveyContract';
import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
    archiveSurveyByIdAction,
    changeSurveyInvitationStateAction,
} from './actions';

export function SurveyArchiveButton({
    archived,
    paused,
    published,
    surveyId,
    surveyKey,
    surveyTitle,
}: {
    archived: boolean;
    paused: boolean;
    published: boolean;
    surveyId: string;
    surveyKey: string;
    surveyTitle: string;
}) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [result, setResult] = useState<{
        message: string;
        success: boolean;
    } | null>(null);

    function update(action: 'pause' | 'resume' | 'close') {
        startTransition(async () => {
            try {
                await changeSurveyInvitationStateAction(surveyId, action);
                setResult({
                    success: true,
                    message:
                        action === 'close'
                            ? 'Otvorene pozivnice su zatvorene.'
                            : action === 'pause'
                              ? 'Slanje je pauzirano.'
                              : 'Slanje je omogućeno.',
                });
                router.refresh();
            } catch {
                setResult({
                    success: false,
                    message:
                        'Nije moguće potvrditi promjenu. Provjeri stanje ankete.',
                });
            }
        });
    }

    function archive() {
        startTransition(async () => {
            const next = await archiveSurveyByIdAction(surveyId);
            setResult({
                message: next.message ?? 'Radnja je završena.',
                success: next.success === true,
            });
            if (next.success) {
                router.refresh();
            }
        });
    }

    return (
        <Stack spacing={2}>
            {published && (
                <>
                    <Button
                        variant="outlined"
                        disabled={pending}
                        onClick={() => update(paused ? 'resume' : 'pause')}
                    >
                        {paused ? 'Nastavi slanje' : 'Pauziraj slanje'}
                    </Button>
                    <Typography level="body3">
                        Pauza zaustavlja nove pozive i podsjetnike. Postojeće
                        poveznice ostaju aktivne.
                    </Typography>
                </>
            )}
            {surveyKey !== advent2026SurveyKey && (
                <ModalConfirm
                    header="Zatvoriti sve otvorene pozivnice?"
                    title="Zatvaranje pozivnica"
                    confirmLabel="Zatvori pozivnice"
                    expectedConfirm={surveyKey}
                    promptLabel={`Upiši „${surveyKey}” za potvrdu`}
                    trigger={
                        <Button
                            color="danger"
                            variant="outlined"
                            disabled={pending}
                        >
                            Zatvori otvorene pozivnice
                        </Button>
                    }
                    onConfirm={() => update('close')}
                >
                    Sve neispunjene pozivnice za sve verzije trajno će se
                    zatvoriti. Za obustavu budućih slanja pauziraj anketu.
                </ModalConfirm>
            )}
            <ModalConfirm
                confirmLabel="Arhiviraj anketu"
                expectedConfirm={surveyKey}
                header="Arhivirati anketu?"
                promptLabel={`Upiši „${surveyKey}” za potvrdu`}
                title={`Arhiviranje ankete ${surveyTitle}`}
                trigger={
                    <Button
                        color="danger"
                        disabled={archived || pending}
                        fullWidth
                        loading={pending}
                        type="button"
                        variant="outlined"
                    >
                        {archived ? 'Anketa je arhivirana' : 'Arhiviraj anketu'}
                    </Button>
                }
                onConfirm={archive}
            >
                <Typography level="body2">
                    Arhivirat će se anketa i sve njezine verzije. Postojeći
                    odgovori ostaju sačuvani za izvještavanje. Otvorene
                    pozivnice ostaju aktivne.
                </Typography>
            </ModalConfirm>
            {result ? (
                <Alert color={result.success ? 'success' : 'danger'}>
                    {result.message}
                </Alert>
            ) : null}
        </Stack>
    );
}
