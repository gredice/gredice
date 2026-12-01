import { ExternalLink, Globe, Warning } from '@gredice/ui/icons';
import { useState } from 'react';
import { useUpdateGardenVisibility } from '../../hooks/useUpdateGardenVisibility';
import { KnownPages } from '../../knownPages';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameMedallion,
    gameCandyClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';

type GardenVisibilityCardProps = {
    gardenId: number;
    gardenName: string;
    isPublic: boolean;
};

export function GardenVisibilityCard({
    gardenId,
    gardenName,
    isPublic,
}: GardenVisibilityCardProps) {
    const updateVisibility = useUpdateGardenVisibility(gardenId);
    const [error, setError] = useState<string | null>(null);
    const publicUrl = KnownPages.GredicePublicGarden(gardenId);

    function handleVisibilityChange(nextPublic: boolean) {
        setError(null);
        updateVisibility.mutate(
            { isPublic: nextPublic },
            {
                onError: () => {
                    setError(
                        'Nije moguće promijeniti vidljivost vrta. Pokušaj ponovno.',
                    );
                },
            },
        );
    }

    return (
        <GameSettingsCard>
            <GameSettingsRow
                description={
                    isPublic
                        ? 'Vrt je vidljiv na popisu i svatko s poveznicom može ga pregledati bez uređivanja.'
                        : 'Vrt je privatan i nije vidljiv na popisu vrtova.'
                }
                icon={
                    <GameMedallion tone="water">
                        <Globe className="size-5" />
                    </GameMedallion>
                }
                label="Vidljivost vrta"
            >
                <GameToggle
                    aria-label={`Vidljivost vrta ${gardenName}`}
                    checked={isPublic}
                    disabled={updateVisibility.isPending}
                    onCheckedChange={handleVisibilityChange}
                />
            </GameSettingsRow>
            {isPublic ? (
                <a
                    className={gameCandyClassName(
                        'inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm sm:self-end',
                    )}
                    data-tone="cream"
                    href={publicUrl}
                    rel="noreferrer"
                    target="_blank"
                >
                    <ExternalLink aria-hidden className="size-4" />
                    Otvori prikaz vrta
                </a>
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
