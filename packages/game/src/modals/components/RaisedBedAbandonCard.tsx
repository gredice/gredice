import { Warning } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import { useAbandonRaisedBed } from '../../hooks/useAbandonRaisedBed';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { RAISED_BED_ABANDON_FAILED_MESSAGE } from '../../raisedBedConstants';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSelect } from '../../shared-ui/game-pieces/GameSelect';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { gameSettingsHintClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';

type RaisedBedAbandonCardProps = {
    gardenId: number;
};

export function RaisedBedAbandonCard({ gardenId }: RaisedBedAbandonCardProps) {
    const { data: currentGarden } = useCurrentGarden();
    const abandonRaisedBed = useAbandonRaisedBed(gardenId);
    const [selectedRaisedBedId, setSelectedRaisedBedId] = useState<string>();
    const [abandonError, setAbandonError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const activeRaisedBeds =
        currentGarden?.id === gardenId
            ? currentGarden.raisedBeds.filter(
                  (raisedBed) => raisedBed.status === 'active',
              )
            : undefined;
    const selectedRaisedBed = activeRaisedBeds?.find(
        (raisedBed) => raisedBed.id.toString() === selectedRaisedBedId,
    );
    const isSelectionValid = selectedRaisedBed?.status === 'active';
    const isActionDisabled = !isSelectionValid || abandonRaisedBed.isPending;

    function handleSelectionChange(raisedBedId: string) {
        setSelectedRaisedBedId(raisedBedId);
        setAbandonError(null);
        setSuccessMessage(null);
    }

    function handleAbandonRaisedBed() {
        if (!selectedRaisedBed || isActionDisabled) {
            return;
        }

        const raisedBedName = selectedRaisedBed.name;
        setAbandonError(null);
        setSuccessMessage(null);
        abandonRaisedBed.mutate(selectedRaisedBed.id, {
            onSuccess: () => {
                setSelectedRaisedBedId(undefined);
                setSuccessMessage(
                    `Postupak napuštanja gredice „${raisedBedName}” je pokrenut.`,
                );
            },
            onError: (error) => {
                setAbandonError(
                    error instanceof Error
                        ? error.message
                        : RAISED_BED_ABANDON_FAILED_MESSAGE,
                );
            },
        });
    }

    return (
        <GameSettingsCard tone="ripe">
            <GameSettingsRow
                description="Odaberi aktivnu gredicu koju želiš odspojiti od vrta."
                icon={
                    <GameMedallion tone="ripe">
                        <Warning className="size-5" color="#7a1a12" />
                    </GameMedallion>
                }
                label="Napuštanje gredice"
            />
            <span className={gameSettingsHintClassName}>
                Napuštanjem se uklanjaju sve biljke, senzori i povezani podaci.
                Radnja se ne može poništiti, a gredicu će biti potrebno ponovno
                zatražiti želiš li je opet koristiti.
            </span>
            <GameSelect
                disabled={
                    activeRaisedBeds === undefined ||
                    activeRaisedBeds.length === 0 ||
                    abandonRaisedBed.isPending
                }
                items={(activeRaisedBeds ?? []).map((raisedBed) => ({
                    label: raisedBed.name,
                    value: raisedBed.id.toString(),
                }))}
                label="Aktivna gredica"
                onValueChange={handleSelectionChange}
                placeholder="Odaberi gredicu"
                value={selectedRaisedBedId}
            />
            {activeRaisedBeds === undefined ? (
                <span className={gameSettingsHintClassName}>
                    Provjeravamo status gredica.
                </span>
            ) : activeRaisedBeds.length === 0 ? (
                <span className={gameSettingsHintClassName}>
                    Vrt nema aktivnih gredica za napuštanje.
                </span>
            ) : null}
            {abandonError ? (
                <GameNotice
                    icon={<Warning aria-hidden />}
                    role="alert"
                    tone="ripe"
                >
                    {abandonError}
                </GameNotice>
            ) : null}
            {successMessage ? (
                <GameNotice role="alert" tone="grass">
                    {successMessage}
                </GameNotice>
            ) : null}
            <ModalConfirm
                title="Potvrdi napuštanje gredice"
                header="Napuštanje gredice"
                confirmLabel="Napusti gredicu"
                onConfirm={handleAbandonRaisedBed}
                trigger={
                    <GameCandyButton
                        aria-busy={abandonRaisedBed.isPending || undefined}
                        className="sm:self-end"
                        disabled={isActionDisabled}
                        tone="ripe"
                    >
                        Napusti gredicu
                    </GameCandyButton>
                }
            >
                <Stack spacing={4}>
                    <Typography>
                        Napuštanjem gredice{' '}
                        <strong>{selectedRaisedBed?.name}</strong> uklonit će se
                        sve biljke, senzori i povezani podaci.
                    </Typography>
                    <Typography level="body2">
                        Potvrdom će se pokrenuti postupak napuštanja. Ova se
                        radnja ne može poništiti.
                    </Typography>
                </Stack>
            </ModalConfirm>
        </GameSettingsCard>
    );
}
