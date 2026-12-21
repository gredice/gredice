import { Check } from '@gredice/ui/icons';
import { type FormEvent, useEffect, useState } from 'react';
import { useRenameGarden } from '../../hooks/useRenameGarden';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import {
    gameSettingsHintClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';

type GardenNameCardProps = {
    gardenId: number;
    gardenName: string;
    gardenCreatedAt?: string | Date;
};

const memberFormatter = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    year: 'numeric',
});

export function GardenNameCard({
    gardenId,
    gardenName,
    gardenCreatedAt,
}: GardenNameCardProps) {
    const renameGarden = useRenameGarden(gardenId);
    const [name, setName] = useState(gardenName);
    // The name a save for this garden confirmed. The notice shows only
    // while the field still holds it, for the same garden.
    const [savedName, setSavedName] = useState<{
        gardenId: number;
        name: string;
    } | null>(null);

    useEffect(() => {
        setName(gardenName);
    }, [gardenName]);

    const trimmedName = name.trim();
    const isRenameDisabled =
        !trimmedName ||
        trimmedName === gardenName.trim() ||
        renameGarden.isPending;

    const handleRenameGarden = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const nextName = name.trim();
        if (!nextName) {
            return;
        }

        setSavedName(null);
        try {
            await renameGarden.mutateAsync({ name: nextName });
            setSavedName({ gardenId, name: nextName });
        } catch (error) {
            console.error('Failed to rename garden', error);
        }
    };

    const saved =
        savedName?.gardenId === gardenId && savedName.name === trimmedName;

    const createdAtDisplay = gardenCreatedAt
        ? memberFormatter.format(new Date(gardenCreatedAt))
        : undefined;

    return (
        <GameSettingsCard>
            <form className="flex flex-col gap-3" onSubmit={handleRenameGarden}>
                <GameInput
                    name="gardenName"
                    label="Naziv vrta"
                    description="Ovo ime će biti prikazano i drugim korisnicima aplikacije Gredice."
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Unesite naziv vrta..."
                    required
                    disabled={renameGarden.isPending}
                />
                <div className={gameSettingsRuleClassName} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {createdAtDisplay ? (
                        <span className={gameSettingsHintClassName}>
                            Kreiran: {createdAtDisplay}
                        </span>
                    ) : (
                        <span />
                    )}
                    <GameCandyButton
                        aria-busy={renameGarden.isPending || undefined}
                        disabled={isRenameDisabled}
                        type="submit"
                    >
                        Spremi
                    </GameCandyButton>
                </div>
                {saved ? (
                    <GameNotice
                        icon={<Check aria-hidden />}
                        role="status"
                        tone="grass"
                    >
                        Naziv vrta je spremljen.
                    </GameNotice>
                ) : null}
            </form>
        </GameSettingsCard>
    );
}
