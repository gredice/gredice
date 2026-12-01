import { Delete, Warning } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useDeleteGarden } from '../../hooks/useDeleteGarden';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { gameSettingsHintClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';

type GardenDangerCardProps = {
    gardenId: number;
    gardenName: string;
};

const fallbackDeleteError =
    'Došlo je do greške prilikom brisanja vrta. Pokušaj ponovno.';

function gardenDeleteAvailabilityMessage(activeRaisedBedCount?: number) {
    if (activeRaisedBedCount === undefined) {
        return 'Provjeravamo status gredica prije brisanja vrta.';
    }

    if (activeRaisedBedCount === 0) {
        return 'Vrt nema aktivnih gredica i možeš ga obrisati.';
    }

    if (activeRaisedBedCount === 1) {
        return 'Vrt ima 1 aktivnu gredicu. Prvo napusti aktivnu gredicu, zatim obriši vrt.';
    }

    return `Vrt ima ${activeRaisedBedCount.toString()} aktivnih gredica. Prvo napusti aktivne gredice, zatim obriši vrt.`;
}

export function GardenDangerCard({
    gardenId,
    gardenName,
}: GardenDangerCardProps) {
    const { data: currentGarden } = useCurrentGarden();
    const deleteGarden = useDeleteGarden();
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const activeRaisedBedCount =
        currentGarden?.id === gardenId
            ? currentGarden.raisedBeds.filter(
                  (raisedBed) => raisedBed.status === 'active',
              ).length
            : undefined;
    const isDeleteAllowed = activeRaisedBedCount === 0;
    const isDeleteDisabled = !isDeleteAllowed || deleteGarden.isPending;

    function handleDeleteGarden() {
        if (isDeleteDisabled) {
            return;
        }

        setDeleteError(null);
        deleteGarden.mutate(
            { gardenId },
            {
                onError: (error) => {
                    setDeleteError(
                        error instanceof Error
                            ? error.message
                            : fallbackDeleteError,
                    );
                },
            },
        );
    }

    return (
        <GameSettingsCard tone="ripe">
            <GameSettingsRow
                description="Brisanjem se vrt uklanja iz aplikacije. Ova radnja se ne može poništiti."
                icon={
                    <GameMedallion tone="ripe">
                        <Warning className="size-5" color="#7a1a12" />
                    </GameMedallion>
                }
                label="Brisanje vrta"
            />
            <span className={gameSettingsHintClassName}>
                {gardenDeleteAvailabilityMessage(activeRaisedBedCount)}
            </span>
            {deleteError ? (
                <GameNotice
                    icon={<Warning aria-hidden />}
                    role="alert"
                    tone="ripe"
                >
                    {deleteError}
                </GameNotice>
            ) : null}
            <ModalConfirm
                title="Potvrdi brisanje vrta"
                header="Brisanje vrta"
                expectedConfirm={gardenName}
                promptLabel={`Upiši "${gardenName}" za potvrdu`}
                confirmLabel="Obriši vrt"
                onConfirm={handleDeleteGarden}
                trigger={
                    <GameCandyButton
                        aria-busy={deleteGarden.isPending || undefined}
                        className="sm:self-end"
                        disabled={isDeleteDisabled}
                        startDecorator={
                            <Delete aria-hidden className="size-4" />
                        }
                        tone="ripe"
                    >
                        Obriši vrt
                    </GameCandyButton>
                }
            >
                <Stack spacing={4}>
                    <Typography>
                        Jeste li sigurni da želite obrisati vrt{' '}
                        <strong>{gardenName}</strong>?
                    </Typography>
                    <Typography level="body2">
                        Vrt će nestati iz popisa vrtova. Brisanje je dostupno
                        samo kada vrt nema aktivnih gredica.
                    </Typography>
                </Stack>
            </ModalConfirm>
        </GameSettingsCard>
    );
}
