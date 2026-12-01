import { Check, MapPinHouse, Warning } from '@gredice/ui/icons';
import { useState } from 'react';
import type { GameCameraSnapshot } from '../../controls/GameCameraRigApi';
import {
    type GardenHomeCamera,
    useUpdateGardenHomeCamera,
} from '../../hooks/useUpdateGardenHomeCamera';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { useGameState } from '../../useGameState';

type GardenHomeCameraCardProps = {
    gardenId: number;
    hasHomeCamera: boolean;
};

function homeCameraFromCurrentSnapshot(
    snapshot: GameCameraSnapshot,
): GardenHomeCamera {
    return {
        position: snapshot.position,
        target: snapshot.target,
        zoom: snapshot.zoom,
    };
}

export function GardenHomeCameraCard({
    gardenId,
    hasHomeCamera,
}: GardenHomeCameraCardProps) {
    const gameCamera = useGameState((state) => state.gameCamera);
    const updateHomeCamera = useUpdateGardenHomeCamera(gardenId);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);

    function handleSaveHomeCamera() {
        setError(null);
        setSaved(false);

        const snapshot = gameCamera?.getSnapshot();
        if (!snapshot) {
            setError(
                'Trenutni položaj kamere nije dostupan. Pokušaj ponovno nakon učitavanja vrta.',
            );
            return;
        }

        updateHomeCamera.mutate(
            { homeCamera: homeCameraFromCurrentSnapshot(snapshot) },
            {
                onSuccess: () => setSaved(true),
                onError: () => {
                    setError(
                        'Nije moguće spremiti početni položaj vrta. Pokušaj ponovno.',
                    );
                },
            },
        );
    }

    return (
        <GameSettingsCard>
            <GameSettingsRow
                description={
                    hasHomeCamera
                        ? 'Spremljeni položaj koristi se pri otvaranju vrta i javnim prikazima.'
                        : 'Spremi trenutni pogled kao početni položaj vrta.'
                }
                icon={
                    <GameMedallion tone="grass">
                        <MapPinHouse className="size-5" />
                    </GameMedallion>
                }
                label="Početni položaj vrta"
            />
            <GameCandyButton
                aria-busy={updateHomeCamera.isPending || undefined}
                className="sm:self-end"
                disabled={!gameCamera || updateHomeCamera.isPending}
                onClick={handleSaveHomeCamera}
                startDecorator={<MapPinHouse aria-hidden className="size-4" />}
                tone="cream"
            >
                Postavi trenutni prikaz
            </GameCandyButton>
            {saved ? (
                <GameNotice
                    icon={<Check aria-hidden />}
                    role="alert"
                    tone="grass"
                >
                    Početni položaj je spremljen.
                </GameNotice>
            ) : null}
            {error ? (
                <GameNotice
                    icon={<Warning aria-hidden />}
                    role="alert"
                    tone="ripe"
                >
                    {error}
                </GameNotice>
            ) : null}
        </GameSettingsCard>
    );
}
