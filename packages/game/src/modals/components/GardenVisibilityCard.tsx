import { ExternalLink, Globe, Warning } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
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
import { gameSettingsRevealClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';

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
    // The link eases in when the garden is made public here, not when the
    // card opens on a public garden.
    const [toggled, setToggled] = useState(false);
    const publicUrl = KnownPages.GredicePublicGarden(gardenId);

    function handleVisibilityChange(nextPublic: boolean) {
        setToggled(true);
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
                // The wrapper grows from nothing; the link's 44 px minimum
                // would hold its own height open from the start.
                <div
                    className={cx(
                        'flex flex-col sm:items-end',
                        toggled && gameSettingsRevealClassName,
                    )}
                >
                    <a
                        className={gameCandyClassName(
                            'inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm',
                        )}
                        data-tone="cream"
                        href={publicUrl}
                        rel="noreferrer"
                        target="_blank"
                    >
                        <ExternalLink aria-hidden className="size-4" />
                        Otvori prikaz vrta
                    </a>
                </div>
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
